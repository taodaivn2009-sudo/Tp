import JSZip from 'jszip';
import { BUILD_AND_META_FILES } from './buildFiles';
import { COMMAND_AND_ENTRYPOINT_JAVA_FILES } from './commandAndEntrypointFiles';
import { COMPAT_MIXIN_AND_TEST_FILES } from './compatMixinAndTestFiles';
import { STORAGE_AND_CONFIG_JAVA_FILES } from './storageAndConfigFiles';
import { MANAGER_JAVA_FILES } from './managerFiles';
import type { LanguageMessages, ModConfig, ModSourceFile } from './types';

export function buildAllProjectFiles(
  config: ModConfig,
  viMessages: LanguageMessages,
  enMessages: LanguageMessages
): ModSourceFile[] {
  const dynamicResourceFiles: ModSourceFile[] = [
    {
      path: 'config/simpletpahome.json',
      language: 'json',
      category: 'config',
      descriptionVi: 'File cấu hình mẫu đặt tại config/simpletpahome.json (đồng bộ trực tiếp với trình chỉnh sửa Config).',
      descriptionEn: 'Sample server configuration at config/simpletpahome.json (synced live with the Config Editor).',
      content: JSON.stringify(config, null, 2) + '\n',
    },
    {
      path: 'src/main/resources/lang/vi_vn.json',
      language: 'json',
      category: 'language',
      descriptionVi: 'Gói ngôn ngữ Tiếng Việt được giải nén tự động ra config/simpletpahome/lang/vi_vn.json.',
      descriptionEn: 'Vietnamese localization bundle auto-extracted to config/simpletpahome/lang/vi_vn.json.',
      content: JSON.stringify(viMessages, null, 2) + '\n',
    },
    {
      path: 'src/main/resources/lang/en_us.json',
      language: 'json',
      category: 'language',
      descriptionVi: 'Gói ngôn ngữ Tiếng Anh được giải nén tự động ra config/simpletpahome/lang/en_us.json.',
      descriptionEn: 'English localization bundle auto-extracted to config/simpletpahome/lang/en_us.json.',
      content: JSON.stringify(enMessages, null, 2) + '\n',
    },
  ];

  return [
    ...BUILD_AND_META_FILES,
    ...dynamicResourceFiles,
    ...COMMAND_AND_ENTRYPOINT_JAVA_FILES,
    ...MANAGER_JAVA_FILES,
    ...STORAGE_AND_CONFIG_JAVA_FILES,
    ...COMPAT_MIXIN_AND_TEST_FILES,
  ];
}

export async function downloadModProjectZip(
  config: ModConfig,
  viMessages: LanguageMessages,
  enMessages: LanguageMessages
): Promise<void> {
  const files = buildAllProjectFiles(config, viMessages, enMessages);
  const zip = new JSZip();
  const root = zip.folder('SimpleTPAHome-1.6.4-Fabric');
  if (!root) {
    return;
  }

  for (const file of files) {
    root.file(file.path, file.content);
  }

  // Also include a .gitignore for clean GitHub repository commits
  root.file(
    '.gitignore',
    `.gradle/\nbuild/\nout/\nrun/\n.idea/\n*.iml\n.vscode/\n*.log\n`
  );

  // Include MIT LICENSE referenced by build.gradle
  root.file(
    'LICENSE',
    `MIT License\n\nCopyright (c) 2026 SimpleTPAHome Contributors\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.\n`
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'SimpleTPAHome-1.0.0-Fabric-1.6.4-Source.zip';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
