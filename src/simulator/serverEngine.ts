import {
  DEFAULT_ALEX_UUID,
  DEFAULT_ADMIN_UUID,
  DEFAULT_HEROBRINE_UUID,
  DEFAULT_STEVE_UUID,
} from '../modProject/defaults';
import type { LanguageMessages, ModConfig } from '../modProject/types';

export interface SimLocation {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  dimension: number; // 0 = Overworld, -1 = Nether, 1 = End
}

export interface SimHomeData {
  name: string;
  ownerUuid: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  dimension: number;
  createdAt: number;
}

export interface SimPlayerData {
  uuid: string;
  lastKnownName: string;
  tpaEnabled: boolean;
  homes: Record<string, SimHomeData>;
  updatedAt: number;
}

export interface SimPlayerState {
  uuid: string;
  name: string;
  online: boolean;
  isOp: boolean;
  location: SimLocation;
  unsafeAtCurrentPos: boolean;
}

export interface SimTpaRequest {
  senderUuid: string;
  receiverUuid: string;
  type: 'TPA' | 'TPA_HERE';
  createdAt: number;
  expiresAt: number;
}

export interface SimPendingTeleport {
  travelerUuid: string;
  requiredPartnerUuid: string | null;
  startLocation: SimLocation;
  destination: () => SimLocation | null;
  onSuccess: () => void;
  executeAt: number;
  lastAnnouncedSecond: number;
  label: string;
}

export interface ConsoleEntry {
  id: number;
  timestamp: string;
  target: string; // 'SERVER' or player name
  rawText: string;
  kind: 'command' | 'info' | 'success' | 'warning' | 'error';
}

const VALID_HOME_REGEX = /^[A-Za-z0-9_-]{1,24}$/;

export function formatDimensionLabel(dim: number): string {
  if (dim === 0) return 'Overworld (0)';
  if (dim === -1) return 'Nether (-1)';
  if (dim === 1) return 'The End (1)';
  return `Dimension ${dim}`;
}

export function stripMinecraftCodes(text: string): string {
  return text.replace(/§[0-9a-fk-or]/gi, '');
}

export class SimpleTPAHomeEngine {
  private config: ModConfig;
  private viMessages: LanguageMessages;
  private enMessages: LanguageMessages;
  private nowFn: () => number;

  public players = new Map<string, SimPlayerState>();
  public loadedDimensions = new Set<number>([0, -1, 1]);
  public unsafeLocations = new Set<string>(); // "dim:x:y:z"

  // Virtual disk + backups + quarantine
  public diskFiles = new Map<string, string>();
  public backupFiles = new Map<string, string[]>();
  public corruptQuarantine: string[] = [];
  public cache = new Map<string, SimPlayerData>();

  // Runtime managers state
  public outgoingTpa = new Map<string, SimTpaRequest>();
  public incomingTpa = new Map<string, SimTpaRequest>();
  public pendingTeleports = new Map<string, SimPendingTeleport>();
  public cooldowns = new Map<string, number>();

  public logs: ConsoleEntry[] = [];
  private logSeq = 1;

  constructor(
    config: ModConfig,
    viMessages: LanguageMessages,
    enMessages: LanguageMessages,
    nowFn: () => number = () => Date.now()
  ) {
    this.config = structuredClone(config);
    this.viMessages = { ...viMessages };
    this.enMessages = { ...enMessages };
    this.nowFn = nowFn;
    this.seedDefaultPlayers();
  }

  public updateConfigAndLang(
    config: ModConfig,
    viMessages: LanguageMessages,
    enMessages: LanguageMessages
  ): void {
    this.config = structuredClone(config);
    this.viMessages = { ...viMessages };
    this.enMessages = { ...enMessages };
  }

  private seedDefaultPlayers(): void {
    this.addPlayer({
      uuid: DEFAULT_STEVE_UUID,
      name: 'Steve',
      online: true,
      isOp: false,
      location: { x: 12.5, y: 64.0, z: -28.5, yaw: 0, pitch: 0, dimension: 0 },
      unsafeAtCurrentPos: false,
    });
    this.addPlayer({
      uuid: DEFAULT_ALEX_UUID,
      name: 'Alex',
      online: true,
      isOp: false,
      location: { x: 245.0, y: 71.0, z: 118.5, yaw: 90, pitch: 0, dimension: 0 },
      unsafeAtCurrentPos: false,
    });
    this.addPlayer({
      uuid: DEFAULT_ADMIN_UUID,
      name: 'NotchAdmin',
      online: true,
      isOp: true,
      location: { x: 0.5, y: 80.0, z: 0.5, yaw: 180, pitch: 0, dimension: 0 },
      unsafeAtCurrentPos: false,
    });
    this.addPlayer({
      uuid: DEFAULT_HEROBRINE_UUID,
      name: 'Herobrine',
      online: false,
      isOp: false,
      location: { x: -48.0, y: 66.0, z: 32.0, yaw: 45, pitch: 0, dimension: -1 },
      unsafeAtCurrentPos: false,
    });
  }

  public addPlayer(player: SimPlayerState): void {
    this.players.set(player.uuid, player);
    if (player.online) {
      this.getOrCreatePlayerData(player.uuid, player.name);
    }
  }

  private formatMessage(key: string, params: Record<string, string | number> = {}): string {
    const bundle = this.config.defaultLanguage === 'en_us' ? this.enMessages : this.viMessages;
    const fallback = this.enMessages;
    const prefix = bundle['prefix'] ?? fallback['prefix'] ?? '[SimpleTPAHome] ';
    let template = bundle[key] ?? fallback[key] ?? key;
    for (const [k, v] of Object.entries(params)) {
      template = template.replaceAll(`{${k}}`, String(v));
    }
    const skipPrefix = key.startsWith('tpa.help.') || key.startsWith('home.list_');
    return skipPrefix ? template : `${prefix}${template}`;
  }

  private emit(target: string, rawText: string, kind: ConsoleEntry['kind'] = 'info'): void {
    const now = new Date(this.nowFn());
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    this.logs.push({
      id: this.logSeq++,
      timestamp: `${hh}:${mm}:${ss}`,
      target,
      rawText,
      kind,
    });
    if (this.logs.length > 160) {
      this.logs.splice(0, this.logs.length - 160);
    }
  }

  private sendTo(uuid: string, key: string, params: Record<string, string | number> = {}, kind: ConsoleEntry['kind'] = 'info'): void {
    const player = this.players.get(uuid);
    if (!player || !player.online) return;
    this.emit(player.name, this.formatMessage(key, params), kind);
  }

  // ---- Permissions ----
  public isAdmin(uuid: string): boolean {
    const p = this.players.get(uuid);
    if (this.config.adminUuids.includes(uuid)) return true;
    const overrides = this.config.playerPermissions[uuid] ?? [];
    if (overrides.includes('simpletpahome.admin')) return true;
    return Boolean(p?.isOp);
  }

  public hasPermission(uuid: string, node: string): boolean {
    if (this.isAdmin(uuid)) return true;
    const overrides = this.config.playerPermissions[uuid] ?? [];
    if (overrides.includes(`-${node}`)) return false;
    if (overrides.includes(node) || overrides.includes('simpletpahome.*')) return true;
    const defaults = new Set([
      'simpletpahome.tpa',
      'simpletpahome.tpahere',
      'simpletpahome.home',
      'simpletpahome.sethome',
      'simpletpahome.delhome',
    ]);
    return defaults.has(node);
  }

  public canBypassCooldown(uuid: string): boolean {
    return this.isAdmin(uuid) || this.hasPermission(uuid, 'simpletpahome.bypass.cooldown');
  }

  public canBypassLimit(uuid: string): boolean {
    return this.isAdmin(uuid) || this.hasPermission(uuid, 'simpletpahome.bypass.limit');
  }

  // ---- Cooldowns ----
  public getCooldownRemaining(uuid: string, category: string): number {
    if (this.canBypassCooldown(uuid)) return 0;
    const key = `${uuid}:${category}`;
    const expireAt = this.cooldowns.get(key);
    if (!expireAt) return 0;
    const rem = expireAt - this.nowFn();
    if (rem <= 0) {
      this.cooldowns.delete(key);
      return 0;
    }
    return Math.ceil(rem / 1000);
  }

  private startCooldown(uuid: string, category: string, seconds: number): void {
    if (seconds <= 0 || this.canBypassCooldown(uuid)) return;
    this.cooldowns.set(`${uuid}:${category}`, this.nowFn() + seconds * 1000);
  }

  // ---- DataStorage (UUID JSON + Backup + Corrupt Recovery) ----
  public getOrCreatePlayerData(uuid: string, lastKnownName?: string): SimPlayerData {
    const cached = this.cache.get(uuid);
    if (cached) {
      if (lastKnownName && cached.lastKnownName !== lastKnownName) {
        cached.lastKnownName = lastKnownName;
        cached.updatedAt = this.nowFn();
        this.savePlayerData(uuid);
      }
      return cached;
    }

    const rawDisk = this.diskFiles.get(uuid);
    if (!rawDisk) {
      const fresh: SimPlayerData = {
        uuid,
        lastKnownName: lastKnownName ?? this.players.get(uuid)?.name ?? 'Unknown',
        tpaEnabled: true,
        homes: {},
        updatedAt: this.nowFn(),
      };
      this.cache.set(uuid, fresh);
      this.savePlayerData(uuid);
      return fresh;
    }

    const parsed = this.tryParsePlayerJson(rawDisk, uuid);
    if (parsed) {
      if (lastKnownName && parsed.lastKnownName !== lastKnownName) {
        parsed.lastKnownName = lastKnownName;
      }
      this.cache.set(uuid, parsed);
      return parsed;
    }

    // Corrupt file detected -> quarantine & restore latest backup
    const quarantineName = `${uuid}-${this.nowFn()}.corrupt.json`;
    this.corruptQuarantine.push(quarantineName);
    this.emit('SERVER', `[SimpleTPAHome] Corrupt JSON quarantined: ${quarantineName}`, 'warning');

    const backups = this.backupFiles.get(uuid) ?? [];
    for (let i = backups.length - 1; i >= 0; i--) {
      const recovered = this.tryParsePlayerJson(backups[i], uuid);
      if (recovered) {
        this.emit('SERVER', `[SimpleTPAHome] Restored UUID ${uuid.slice(0, 8)} from rolling backup.`, 'success');
        this.cache.set(uuid, recovered);
        this.savePlayerData(uuid);
        return recovered;
      }
    }

    const fallback: SimPlayerData = {
      uuid,
      lastKnownName: lastKnownName ?? this.players.get(uuid)?.name ?? 'Unknown',
      tpaEnabled: true,
      homes: {},
      updatedAt: this.nowFn(),
    };
    this.cache.set(uuid, fallback);
    this.savePlayerData(uuid);
    return fallback;
  }

  private tryParsePlayerJson(raw: string, expectedUuid: string): SimPlayerData | null {
    try {
      const parsed = JSON.parse(raw) as SimPlayerData;
      if (!parsed || typeof parsed !== 'object' || typeof parsed.homes !== 'object') {
        return null;
      }
      parsed.uuid = expectedUuid;
      return parsed;
    } catch {
      return null;
    }
  }

  public savePlayerData(uuid: string): void {
    const data = this.cache.get(uuid);
    if (!data) return;
    const existing = this.diskFiles.get(uuid);
    if (existing) {
      const list = this.backupFiles.get(uuid) ?? [];
      list.push(existing);
      while (list.length > this.config.maxBackupsPerPlayer) {
        list.shift();
      }
      this.backupFiles.set(uuid, list);
    }
    this.diskFiles.set(uuid, JSON.stringify(data, null, 2));
  }

  public simulateServerRestart(): void {
    // Save all cached profiles, drop in-memory state (TPA requests, pending teleports, cache)
    for (const uuid of this.cache.keys()) {
      this.savePlayerData(uuid);
    }
    this.cache.clear();
    this.outgoingTpa.clear();
    this.incomingTpa.clear();
    this.pendingTeleports.clear();
    this.cooldowns.clear();
    this.emit('SERVER', '[SimpleTPAHome] Simulated Fabric 1.6.4 Server restart complete. Reloading UUID files from disk...', 'warning');
    for (const p of this.players.values()) {
      if (p.online) {
        this.getOrCreatePlayerData(p.uuid, p.name);
      }
    }
  }

  public corruptPlayerFileOnDisk(uuid: string): void {
    this.diskFiles.set(uuid, '{ BROKEN_CORRUPT_JSON !!!');
    this.cache.delete(uuid);
    this.emit('SERVER', `[SimpleTPAHome] Injected corrupt JSON into playerdata/${uuid}.json`, 'error');
  }

  // ---- Safety & World Helpers ----
  private locKey(loc: SimLocation): string {
    return `${loc.dimension}:${Math.floor(loc.x)}:${Math.floor(loc.y)}:${Math.floor(loc.z)}`;
  }

  public isSafeLocation(loc: SimLocation): boolean {
    if (!this.loadedDimensions.has(loc.dimension)) return false;
    if (loc.y < 1 || loc.y > 253) return false;
    return !this.unsafeLocations.has(this.locKey(loc));
  }

  public setLocationUnsafe(loc: SimLocation, unsafe: boolean): void {
    const k = this.locKey(loc);
    if (unsafe) this.unsafeLocations.add(k);
    else this.unsafeLocations.delete(k);
  }

  public movePlayer(uuid: string, dx: number, dy: number, dz: number): void {
    const p = this.players.get(uuid);
    if (!p) return;
    p.location = {
      ...p.location,
      x: Number((p.location.x + dx).toFixed(2)),
      y: Number((p.location.y + dy).toFixed(2)),
      z: Number((p.location.z + dz).toFixed(2)),
    };
    this.tick();
  }

  public setPlayerDimension(uuid: string, dim: number): void {
    const p = this.players.get(uuid);
    if (!p) return;
    p.location = { ...p.location, dimension: dim };
    this.emit(p.name, `Moved to ${formatDimensionLabel(dim)}`, 'info');
  }

  public setPlayerOnline(uuid: string, online: boolean): void {
    const p = this.players.get(uuid);
    if (!p || p.online === online) return;
    p.online = online;
    if (online) {
      this.getOrCreatePlayerData(p.uuid, p.name);
      this.emit('SERVER', `${p.name} joined Fabric Server 1.6.4 (UUID: ${p.uuid.slice(0, 8)}...)`, 'info');
    } else {
      this.emit('SERVER', `${p.name} left the game`, 'warning');
      this.onPlayerDisconnect(p.uuid, p.name);
    }
  }

  public onPlayerDisconnect(uuid: string, name: string): void {
    const outgoing = this.outgoingTpa.get(uuid);
    if (outgoing) {
      this.outgoingTpa.delete(uuid);
      this.incomingTpa.delete(outgoing.receiverUuid);
      this.sendTo(outgoing.receiverUuid, 'tpa.cancelled_disconnect', { player: name }, 'warning');
    }
    const incoming = this.incomingTpa.get(uuid);
    if (incoming) {
      this.incomingTpa.delete(uuid);
      this.outgoingTpa.delete(incoming.senderUuid);
      this.sendTo(incoming.senderUuid, 'tpa.cancelled_disconnect', { player: name }, 'warning');
    }
    this.pendingTeleports.delete(uuid);
    for (const [traveler, pending] of this.pendingTeleports.entries()) {
      if (pending.requiredPartnerUuid === uuid) {
        this.pendingTeleports.delete(traveler);
        this.sendTo(traveler, 'teleport.cancelled_offline', {}, 'error');
      }
    }
    this.savePlayerData(uuid);
  }

  // ---- Teleport Manager ----
  private scheduleTeleport(
    travelerUuid: string,
    requiredPartnerUuid: string | null,
    destination: () => SimLocation | null,
    onSuccess: () => void,
    label: string
  ): boolean {
    const traveler = this.players.get(travelerUuid);
    if (!traveler || !traveler.online) return false;
    if (this.pendingTeleports.has(travelerUuid)) {
      this.sendTo(travelerUuid, 'teleport.already_pending', {}, 'warning');
      return false;
    }

    const delay = this.config.teleportDelaySeconds;
    if (delay <= 0) {
      return this.executeTeleportNow(travelerUuid, requiredPartnerUuid, destination, onSuccess);
    }

    this.pendingTeleports.set(travelerUuid, {
      travelerUuid,
      requiredPartnerUuid,
      startLocation: { ...traveler.location },
      destination,
      onSuccess,
      executeAt: this.nowFn() + delay * 1000,
      lastAnnouncedSecond: delay,
      label,
    });
    this.sendTo(travelerUuid, 'teleport.countdown_start', { seconds: delay }, 'info');
    return true;
  }

  private executeTeleportNow(
    travelerUuid: string,
    requiredPartnerUuid: string | null,
    destinationFn: () => SimLocation | null,
    onSuccess: () => void
  ): boolean {
    const traveler = this.players.get(travelerUuid);
    if (!traveler || !traveler.online) return false;
    if (requiredPartnerUuid && !this.players.get(requiredPartnerUuid)?.online) {
      this.sendTo(travelerUuid, 'teleport.cancelled_offline', {}, 'error');
      return false;
    }

    const dest = destinationFn();
    if (!dest || !this.loadedDimensions.has(dest.dimension)) {
      this.sendTo(travelerUuid, 'teleport.cancelled_unsafe', {}, 'error');
      return false;
    }
    if (this.config.safeLocationCheck && !this.isSafeLocation(dest)) {
      this.sendTo(travelerUuid, 'teleport.cancelled_unsafe', {}, 'error');
      return false;
    }

    traveler.location = { ...dest };
    onSuccess();
    this.sendTo(travelerUuid, 'teleport.success', {}, 'success');
    return true;
  }

  public tick(): void {
    const now = this.nowFn();

    // 1. Check TPA request expirations
    for (const req of Array.from(this.outgoingTpa.values())) {
      if (now >= req.expiresAt) {
        this.outgoingTpa.delete(req.senderUuid);
        this.incomingTpa.delete(req.receiverUuid);
        const senderName = this.players.get(req.senderUuid)?.name ?? 'Unknown';
        const receiverName = this.players.get(req.receiverUuid)?.name ?? 'Unknown';
        this.sendTo(req.senderUuid, 'tpa.expired_sender', { player: receiverName }, 'warning');
        this.sendTo(req.receiverUuid, 'tpa.expired_receiver', { player: senderName }, 'warning');
      }
    }

    // 2. Check pending teleport countdowns & movement cancellation
    for (const [travelerUuid, pending] of Array.from(this.pendingTeleports.entries())) {
      const traveler = this.players.get(travelerUuid);
      if (!traveler || !traveler.online) {
        this.pendingTeleports.delete(travelerUuid);
        continue;
      }
      if (pending.requiredPartnerUuid && !this.players.get(pending.requiredPartnerUuid)?.online) {
        this.pendingTeleports.delete(travelerUuid);
        this.sendTo(travelerUuid, 'teleport.cancelled_offline', {}, 'error');
        continue;
      }
      if (this.config.cancelTeleportOnMove) {
        const dx = traveler.location.x - pending.startLocation.x;
        const dy = traveler.location.y - pending.startLocation.y;
        const dz = traveler.location.z - pending.startLocation.z;
        const distSq = dx * dx + dy * dy + dz * dz;
        const thresh = this.config.moveCancelThresholdBlocks;
        if (traveler.location.dimension !== pending.startLocation.dimension || distSq > thresh * thresh) {
          this.pendingTeleports.delete(travelerUuid);
          this.sendTo(travelerUuid, 'teleport.cancelled_move', {}, 'error');
          continue;
        }
      }

      const remMs = pending.executeAt - now;
      if (remMs <= 0) {
        this.pendingTeleports.delete(travelerUuid);
        this.executeTeleportNow(
          pending.travelerUuid,
          pending.requiredPartnerUuid,
          pending.destination,
          pending.onSuccess
        );
        continue;
      }
      const remSec = Math.ceil(remMs / 1000);
      if (remSec < pending.lastAnnouncedSecond) {
        pending.lastAnnouncedSecond = remSec;
        this.sendTo(travelerUuid, 'teleport.countdown_tick', { seconds: remSec }, 'info');
      }
    }
  }

  // ---- Command Execution ----
  public executeCommand(senderUuid: string, rawCommand: string): boolean {
    const sender = this.players.get(senderUuid);
    if (!sender || !sender.online) return false;

    const trimmed = rawCommand.trim();
    if (!trimmed) return false;

    const normalized = trimmed.startsWith('/') ? trimmed.slice(1) : trimmed;
    const parts = normalized.split(/\s+/);
    const cmd = parts[0].toLowerCase();
    const args = parts.slice(1);

    this.emit(sender.name, `/${normalized}`, 'command');

    switch (cmd) {
      case 'tpa':
        if (args.length === 0) {
          this.sendTpaHelp(senderUuid);
          return true;
        }
        return this.sendTpa(senderUuid, args[0], 'TPA');
      case 'tpahere':
        if (args.length === 0) {
          this.sendTpaHelp(senderUuid);
          return false;
        }
        return this.sendTpa(senderUuid, args[0], 'TPA_HERE');
      case 'tpaccept':
        return this.acceptTpa(senderUuid);
      case 'tpdeny':
        return this.denyTpa(senderUuid);
      case 'tpcancel':
        return this.cancelTpa(senderUuid);
      case 'tpatoggle':
        return this.toggleTpa(senderUuid);
      case 'sethome':
        return this.setHome(senderUuid, args[0] ?? 'home');
      case 'home':
        return this.goHome(senderUuid, args[0] ?? 'home');
      case 'delhome':
        return this.delHome(senderUuid, args[0]);
      case 'homes':
        return this.listHomes(senderUuid);
      case 'renamehome':
        return this.renameHome(senderUuid, args[0], args[1]);
      default:
        this.emit(sender.name, `Unknown command: /${cmd}. Try /tpa or /homes.`, 'error');
        return false;
    }
  }

  private findOnlineByName(name: string): SimPlayerState | undefined {
    const target = name.toLowerCase();
    for (const p of this.players.values()) {
      if (p.online && p.name.toLowerCase() === target) {
        return p;
      }
    }
    return undefined;
  }

  private sendTpaHelp(uuid: string): void {
    this.sendTo(uuid, 'tpa.help.header', {}, 'info');
    this.sendTo(uuid, 'tpa.help.line1', {}, 'info');
    this.sendTo(uuid, 'tpa.help.line2', {}, 'info');
    this.sendTo(uuid, 'tpa.help.line3', {}, 'info');
    this.sendTo(uuid, 'tpa.help.line4', {}, 'info');
    this.sendTo(uuid, 'tpa.help.line5', {}, 'info');
    this.sendTo(uuid, 'tpa.help.line6', {}, 'info');
  }

  private sendTpa(senderUuid: string, targetName: string, type: 'TPA' | 'TPA_HERE'): boolean {
    const cmdKey = type === 'TPA' ? 'tpa' : 'tpahere';
    const perm = type === 'TPA' ? 'simpletpahome.tpa' : 'simpletpahome.tpahere';
    if (!this.config.commands[cmdKey]) {
      this.sendTo(senderUuid, 'error.command_disabled', {}, 'error');
      return false;
    }
    if (!this.hasPermission(senderUuid, perm)) {
      this.sendTo(senderUuid, 'error.no_permission', {}, 'error');
      return false;
    }

    const target = this.findOnlineByName(targetName);
    if (!target) {
      this.sendTo(senderUuid, 'error.player_not_found', { player: targetName }, 'error');
      return false;
    }
    if (target.uuid === senderUuid) {
      this.sendTo(senderUuid, 'error.self_tpa', {}, 'error');
      return false;
    }

    const cdLeft = this.getCooldownRemaining(senderUuid, 'tpa');
    if (cdLeft > 0) {
      this.sendTo(senderUuid, 'error.cooldown', { seconds: cdLeft }, 'warning');
      return false;
    }
    const spamLeft = this.getCooldownRemaining(senderUuid, 'tpa_spam');
    if (spamLeft > 0) {
      this.sendTo(senderUuid, 'error.rate_limit', { seconds: spamLeft }, 'warning');
      return false;
    }

    const targetData = this.getOrCreatePlayerData(target.uuid, target.name);
    if (!targetData.tpaEnabled) {
      this.sendTo(senderUuid, 'tpa.target_toggled_off', { player: target.name }, 'warning');
      return false;
    }

    this.tick();
    if (this.outgoingTpa.has(senderUuid)) {
      this.sendTo(senderUuid, 'tpa.already_pending_outgoing', {}, 'warning');
      return false;
    }
    if (this.incomingTpa.has(target.uuid)) {
      this.sendTo(senderUuid, 'tpa.already_pending_incoming', { player: target.name }, 'warning');
      return false;
    }

    const exp = this.config.tpaExpirationSeconds;
    const now = this.nowFn();
    const req: SimTpaRequest = {
      senderUuid,
      receiverUuid: target.uuid,
      type,
      createdAt: now,
      expiresAt: now + exp * 1000,
    };
    this.outgoingTpa.set(senderUuid, req);
    this.incomingTpa.set(target.uuid, req);
    this.startCooldown(senderUuid, 'tpa_spam', this.config.tpaSpamWindowSeconds);

    const senderName = this.players.get(senderUuid)?.name ?? 'Unknown';
    if (type === 'TPA') {
      this.sendTo(senderUuid, 'tpa.sent', { player: target.name, seconds: exp }, 'success');
      this.sendTo(target.uuid, 'tpa.received', { player: senderName, seconds: exp }, 'info');
    } else {
      this.sendTo(senderUuid, 'tpa.here_sent', { player: target.name, seconds: exp }, 'success');
      this.sendTo(target.uuid, 'tpa.here_received', { player: senderName, seconds: exp }, 'info');
    }
    return true;
  }

  private acceptTpa(receiverUuid: string): boolean {
    if (!this.config.commands.tpaccept) {
      this.sendTo(receiverUuid, 'error.command_disabled', {}, 'error');
      return false;
    }
    if (!this.hasPermission(receiverUuid, 'simpletpahome.tpa')) {
      this.sendTo(receiverUuid, 'error.no_permission', {}, 'error');
      return false;
    }

    this.tick();
    const req = this.incomingTpa.get(receiverUuid);
    if (!req) {
      this.sendTo(receiverUuid, 'tpa.no_pending_incoming', {}, 'warning');
      return false;
    }
    this.incomingTpa.delete(receiverUuid);
    this.outgoingTpa.delete(req.senderUuid);

    const sender = this.players.get(req.senderUuid);
    const receiver = this.players.get(receiverUuid);
    if (!sender || !sender.online || !receiver) {
      this.sendTo(receiverUuid, 'teleport.cancelled_offline', {}, 'error');
      return false;
    }

    this.sendTo(receiverUuid, 'tpa.accepted_receiver', { player: sender.name }, 'success');
    this.sendTo(sender.uuid, 'tpa.accepted_sender', { player: receiver.name }, 'success');

    const travelerUuid = req.type === 'TPA' ? req.senderUuid : receiverUuid;
    const anchorUuid = req.type === 'TPA' ? receiverUuid : req.senderUuid;
    const anchorName = this.players.get(anchorUuid)?.name ?? 'Target';

    return this.scheduleTeleport(
      travelerUuid,
      anchorUuid,
      () => this.players.get(anchorUuid)?.location ?? null,
      () => this.startCooldown(req.senderUuid, 'tpa', this.config.tpaCooldownSeconds),
      `TPA → ${anchorName}`
    );
  }

  private denyTpa(receiverUuid: string): boolean {
    if (!this.config.commands.tpdeny) {
      this.sendTo(receiverUuid, 'error.command_disabled', {}, 'error');
      return false;
    }
    if (!this.hasPermission(receiverUuid, 'simpletpahome.tpa')) {
      this.sendTo(receiverUuid, 'error.no_permission', {}, 'error');
      return false;
    }

    this.tick();
    const req = this.incomingTpa.get(receiverUuid);
    if (!req) {
      this.sendTo(receiverUuid, 'tpa.no_pending_incoming', {}, 'warning');
      return false;
    }
    this.incomingTpa.delete(receiverUuid);
    this.outgoingTpa.delete(req.senderUuid);

    const senderName = this.players.get(req.senderUuid)?.name ?? 'Unknown';
    const receiverName = this.players.get(receiverUuid)?.name ?? 'Unknown';
    this.sendTo(receiverUuid, 'tpa.denied_receiver', { player: senderName }, 'warning');
    this.sendTo(req.senderUuid, 'tpa.denied_sender', { player: receiverName }, 'warning');
    return true;
  }

  private cancelTpa(senderUuid: string): boolean {
    if (!this.config.commands.tpcancel) {
      this.sendTo(senderUuid, 'error.command_disabled', {}, 'error');
      return false;
    }
    if (!this.hasPermission(senderUuid, 'simpletpahome.tpa')) {
      this.sendTo(senderUuid, 'error.no_permission', {}, 'error');
      return false;
    }

    this.tick();
    const req = this.outgoingTpa.get(senderUuid);
    if (!req) {
      this.sendTo(senderUuid, 'tpa.no_pending_outgoing', {}, 'warning');
      return false;
    }
    this.outgoingTpa.delete(senderUuid);
    this.incomingTpa.delete(req.receiverUuid);

    const senderName = this.players.get(senderUuid)?.name ?? 'Unknown';
    const receiverName = this.players.get(req.receiverUuid)?.name ?? 'Unknown';
    this.sendTo(senderUuid, 'tpa.cancelled_sender', { player: receiverName }, 'warning');
    this.sendTo(req.receiverUuid, 'tpa.cancelled_receiver', { player: senderName }, 'warning');
    return true;
  }

  private toggleTpa(uuid: string): boolean {
    if (!this.config.commands.tpatoggle) {
      this.sendTo(uuid, 'error.command_disabled', {}, 'error');
      return false;
    }
    if (!this.hasPermission(uuid, 'simpletpahome.tpa')) {
      this.sendTo(uuid, 'error.no_permission', {}, 'error');
      return false;
    }
    const p = this.players.get(uuid);
    const data = this.getOrCreatePlayerData(uuid, p?.name);
    data.tpaEnabled = !data.tpaEnabled;
    data.updatedAt = this.nowFn();
    this.savePlayerData(uuid);
    this.sendTo(uuid, data.tpaEnabled ? 'tpa.toggle_on' : 'tpa.toggle_off', {}, data.tpaEnabled ? 'success' : 'warning');
    return true;
  }

  // ---- Home Commands ----
  private setHome(uuid: string, rawName: string): boolean {
    if (!this.config.commands.sethome) {
      this.sendTo(uuid, 'error.command_disabled', {}, 'error');
      return false;
    }
    if (!this.hasPermission(uuid, 'simpletpahome.sethome')) {
      this.sendTo(uuid, 'error.no_permission', {}, 'error');
      return false;
    }

    const name = rawName.trim() || 'home';
    if (!VALID_HOME_REGEX.test(name)) {
      this.sendTo(uuid, 'error.invalid_name', {}, 'error');
      return false;
    }

    const player = this.players.get(uuid);
    if (!player) return false;
    const data = this.getOrCreatePlayerData(uuid, player.name);
    const key = name.toLowerCase();

    if (data.homes[key]) {
      this.sendTo(uuid, 'home.already_exists', { home: name }, 'error');
      return false;
    }

    const currentCount = Object.keys(data.homes).length;
    const limit = this.config.defaultHomeLimit;
    if (!this.canBypassLimit(uuid) && currentCount >= limit) {
      this.sendTo(uuid, 'home.limit_reached', { current: currentCount, limit }, 'error');
      return false;
    }

    const loc = player.location;
    data.homes[key] = {
      name,
      ownerUuid: uuid,
      x: loc.x,
      y: loc.y,
      z: loc.z,
      yaw: loc.yaw,
      pitch: loc.pitch,
      dimension: loc.dimension,
      createdAt: this.nowFn(),
    };
    data.updatedAt = this.nowFn();
    this.savePlayerData(uuid);

    this.sendTo(
      uuid,
      'home.set_success',
      {
        home: name,
        x: loc.x.toFixed(1),
        y: loc.y.toFixed(1),
        z: loc.z.toFixed(1),
        dimension: formatDimensionLabel(loc.dimension),
      },
      'success'
    );
    return true;
  }

  private goHome(uuid: string, rawName: string): boolean {
    if (!this.config.commands.home) {
      this.sendTo(uuid, 'error.command_disabled', {}, 'error');
      return false;
    }
    if (!this.hasPermission(uuid, 'simpletpahome.home')) {
      this.sendTo(uuid, 'error.no_permission', {}, 'error');
      return false;
    }

    const cdLeft = this.getCooldownRemaining(uuid, 'home');
    if (cdLeft > 0) {
      this.sendTo(uuid, 'error.cooldown', { seconds: cdLeft }, 'warning');
      return false;
    }

    const name = rawName.trim() || 'home';
    const player = this.players.get(uuid);
    const data = this.getOrCreatePlayerData(uuid, player?.name);
    const home = data.homes[name.toLowerCase()];
    if (!home) {
      this.sendTo(uuid, 'home.not_found', { home: name }, 'error');
      return false;
    }

    if (!this.loadedDimensions.has(home.dimension)) {
      this.sendTo(
        uuid,
        'home.invalid_dimension',
        { home: home.name, dimension: formatDimensionLabel(home.dimension) },
        'error'
      );
      return false;
    }

    const dest: SimLocation = {
      x: home.x,
      y: home.y,
      z: home.z,
      yaw: home.yaw,
      pitch: home.pitch,
      dimension: home.dimension,
    };
    if (this.config.safeLocationCheck && !this.isSafeLocation(dest)) {
      this.sendTo(uuid, 'home.unsafe_location', { home: home.name }, 'error');
      return false;
    }

    return this.scheduleTeleport(
      uuid,
      null,
      () => dest,
      () => this.startCooldown(uuid, 'home', this.config.homeCooldownSeconds),
      `Home: ${home.name}`
    );
  }

  private delHome(uuid: string, rawName?: string): boolean {
    if (!this.config.commands.delhome) {
      this.sendTo(uuid, 'error.command_disabled', {}, 'error');
      return false;
    }
    if (!this.hasPermission(uuid, 'simpletpahome.delhome')) {
      this.sendTo(uuid, 'error.no_permission', {}, 'error');
      return false;
    }
    if (!rawName || !rawName.trim()) {
      this.sendTo(uuid, 'home.usage_delhome', {}, 'warning');
      return false;
    }

    const player = this.players.get(uuid);
    const data = this.getOrCreatePlayerData(uuid, player?.name);
    const key = rawName.trim().toLowerCase();
    const existing = data.homes[key];
    if (!existing) {
      this.sendTo(uuid, 'home.not_found', { home: rawName }, 'error');
      return false;
    }
    delete data.homes[key];
    data.updatedAt = this.nowFn();
    this.savePlayerData(uuid);
    this.sendTo(uuid, 'home.deleted', { home: existing.name }, 'success');
    return true;
  }

  private renameHome(uuid: string, oldRaw?: string, newRaw?: string): boolean {
    if (!this.config.commands.renamehome) {
      this.sendTo(uuid, 'error.command_disabled', {}, 'error');
      return false;
    }
    if (!this.hasPermission(uuid, 'simpletpahome.sethome')) {
      this.sendTo(uuid, 'error.no_permission', {}, 'error');
      return false;
    }
    if (!oldRaw || !newRaw) {
      this.sendTo(uuid, 'home.usage_renamehome', {}, 'warning');
      return false;
    }
    const newName = newRaw.trim();
    if (!VALID_HOME_REGEX.test(newName)) {
      this.sendTo(uuid, 'error.invalid_name', {}, 'error');
      return false;
    }

    const player = this.players.get(uuid);
    const data = this.getOrCreatePlayerData(uuid, player?.name);
    const oldKey = oldRaw.trim().toLowerCase();
    const newKey = newName.toLowerCase();
    const existing = data.homes[oldKey];
    if (!existing) {
      this.sendTo(uuid, 'home.not_found', { home: oldRaw }, 'error');
      return false;
    }
    if (data.homes[newKey]) {
      this.sendTo(uuid, 'home.already_exists', { home: newName }, 'error');
      return false;
    }

    delete data.homes[oldKey];
    data.homes[newKey] = { ...existing, name: newName };
    data.updatedAt = this.nowFn();
    this.savePlayerData(uuid);
    this.sendTo(uuid, 'home.renamed', { old: existing.name, new: newName }, 'success');
    return true;
  }

  private listHomes(uuid: string): boolean {
    if (!this.config.commands.homes) {
      this.sendTo(uuid, 'error.command_disabled', {}, 'error');
      return false;
    }
    if (!this.hasPermission(uuid, 'simpletpahome.home')) {
      this.sendTo(uuid, 'error.no_permission', {}, 'error');
      return false;
    }

    const player = this.players.get(uuid);
    const data = this.getOrCreatePlayerData(uuid, player?.name);
    const homes = Object.values(data.homes);
    if (homes.length === 0) {
      this.sendTo(uuid, 'home.list_empty', {}, 'info');
      return true;
    }

    const limitLabel = this.canBypassLimit(uuid) ? '∞' : String(this.config.defaultHomeLimit);
    this.sendTo(uuid, 'home.list_header', { count: homes.length, limit: limitLabel }, 'info');
    for (const home of homes) {
      this.sendTo(
        uuid,
        'home.list_entry',
        {
          home: home.name,
          dimension: formatDimensionLabel(home.dimension),
          x: home.x.toFixed(1),
          y: home.y.toFixed(1),
          z: home.z.toFixed(1),
        },
        'info'
      );
    }
    return true;
  }
}
