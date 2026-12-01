export interface ModSourceFile {
  path: string;
  language: 'java' | 'json' | 'groovy' | 'yaml' | 'properties' | 'markdown';
  category:
    | 'entrypoint'
    | 'commands'
    | 'managers'
    | 'storage'
    | 'config'
    | 'permissions'
    | 'language'
    | 'compat'
    | 'mixin'
    | 'resources'
    | 'build'
    | 'ci'
    | 'tests'
    | 'docs';
  descriptionVi: string;
  descriptionEn: string;
  content: string;
}

export interface ModCommandToggles {
  tpa: boolean;
  tpahere: boolean;
  tpaccept: boolean;
  tpdeny: boolean;
  tpcancel: boolean;
  tpatoggle: boolean;
  sethome: boolean;
  home: boolean;
  delhome: boolean;
  homes: boolean;
  renamehome: boolean;
}

export interface ModConfig {
  defaultHomeLimit: number;
  tpaExpirationSeconds: number;
  teleportDelaySeconds: number;
  tpaCooldownSeconds: number;
  homeCooldownSeconds: number;
  tpaSpamWindowSeconds: number;
  cancelTeleportOnMove: boolean;
  moveCancelThresholdBlocks: number;
  safeLocationCheck: boolean;
  autoSaveIntervalSeconds: number;
  maxBackupsPerPlayer: number;
  defaultLanguage: 'vi_vn' | 'en_us';
  commands: ModCommandToggles;
  adminUuids: string[];
  playerPermissions: Record<string, string[]>;
}

export type LanguageMessages = Record<string, string>;
