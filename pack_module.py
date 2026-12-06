#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (c) 2025-2026 Seyud
# Device Faker: https://github.com/Seyud/device_faker

"""
打包 Magisk 模块脚本
将 module/ 目录打包为可安装的 ZIP 文件
"""

import os
import zipfile
import datetime

def needs_lf_conversion(file_path):
    """检查文件是否需要转换为 LF 换行符"""
    with open(file_path, 'rb') as f:
        content = f.read()
    return b'\r\n' in content

def convert_to_lf(file_path, rel_path):
    """将文件转换为 LF 换行符（仅当需要时）"""
    if not needs_lf_conversion(file_path):
        print(f"  跳过 (已是 LF): {rel_path}")
        return
    
    with open(file_path, 'rb') as f:
        content = f.read()
    
    content = content.replace(b'\r\n', b'\n')
    
    with open(file_path, 'wb') as f:
        f.write(content)
    
    print(f"  转换: {rel_path}")

def create_magisk_module_zip():
    """创建 Magisk 模块 ZIP 包"""
    project_root = os.path.dirname(os.path.abspath(__file__))
    module_dir = os.path.join(project_root, "module")
    output_dir = os.path.join(project_root, "output")
    
    # 创建 output 目录（如果不存在）
    os.makedirs(output_dir, exist_ok=True)
    
    # 转换所有 .sh 与 update-binary 文件为 LF 换行符
    print("正在处理模块脚本换行符...")
    for root, dirs, files in os.walk(module_dir):
        for file in files:
            if file.endswith('.sh') or file == 'update-binary':
                file_path = os.path.join(root, file)
                rel_path = os.path.relpath(file_path, module_dir)
                convert_to_lf(file_path, rel_path)

    # 若存在已编译产物且 module/zygisk/arm64-v8a.so 尚未就位，则直接纳入打包
    staged_so = os.path.join(module_dir, "zygisk", "arm64-v8a.so")
    built_so = None
    if not os.path.exists(staged_so):
        for profile in ("release", "debug"):
            candidate = os.path.join(
                project_root, "target", "aarch64-linux-android", profile, "libzygisk.so"
            )
            if os.path.exists(candidate):
                built_so = candidate
                break

    if not os.path.exists(staged_so) and built_so is None:
        print("⚠️ 警告: 未找到 zygisk/arm64-v8a.so 或编译产物 libzygisk.so（请先用 cargo run -p xtask -- build -r 构建）")

    # 生成带时间戳的 ZIP 文件名
    timestamp = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
    zip_filename = f"morph_kit_{timestamp}.zip"
    zip_path = os.path.join(output_dir, zip_filename)

    print(f"\n开始打包 Magisk 模块...")
    print(f"输出文件: {zip_filename}")

    excluded_names = {".gitignore", ".gitkeep"}

    with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as zipf:
        # 遍历 module 目录
        for root, dirs, files in os.walk(module_dir):
            for file in files:
                if file in excluded_names:
                    continue
                file_path = os.path.join(root, file)
                # 计算相对路径（相对于 module 目录）
                arcname = os.path.relpath(file_path, module_dir).replace("\\", "/")

                zipf.write(file_path, arcname)
                print(f"  添加: {arcname}")

        if built_so is not None:
            zipf.write(built_so, "zygisk/arm64-v8a.so")
            print("  添加: zygisk/arm64-v8a.so (from target/)")
    
    # 获取文件大小
    file_size = os.path.getsize(zip_path)
    size_mb = file_size / (1024 * 1024)
    
    print(f"\n✅ 打包完成！")
    print(f"📦 文件: output/{zip_filename}")
    print(f"📏 大小: {size_mb:.2f} MB")
    print(f"\n请将此 ZIP 文件通过root管理器安装")

if __name__ == "__main__":
    create_magisk_module_zip()
