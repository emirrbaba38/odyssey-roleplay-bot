import {
  AttachmentBuilder, ChannelType, MessageFlags, PermissionFlagsBits, Routes, SlashCommandBuilder,
  type ChatInputCommandInteraction, type Client, type Guild, type TextChannel,
} from "discord.js";
import { STAR_WARS_GUILD_NAME } from "../events/auto-role.js";

const archiveName = "odyssey-yedek-kasasi";
const archiveTopic = "Odyssey Roleplay · Yapı yedeği v1";
const archiveFile = "odyssey-star-wars-v1.json";
const reason = "Odyssey Star Wars yapı yedeği";
const active = new Set<string>();
const supportedTypes = new Set<number>([
  ChannelType.GuildCategory, ChannelType.GuildText, ChannelType.GuildVoice, ChannelType.GuildAnnouncement,
  ChannelType.GuildStageVoice, ChannelType.GuildForum, ChannelType.GuildMedia,
]);

type StoredRole = {
  id: string; name: string; position: number; managed: boolean;
  color: number; permissions: string; hoist: boolean; mentionable: boolean;
};
type StoredChannel = {
  id: string; type: number; name: string; position: number; parent_id?: string | null;
  topic?: string | null; nsfw?: boolean; bitrate?: number; user_limit?: number;
  rate_limit_per_user?: number; video_quality_mode?: number;
  default_auto_archive_duration?: number; default_thread_rate_limit_per_user?: number;
  default_sort_order?: number | null; default_forum_layout?: number;
  permission_overwrites?: { id: string; type: number; allow: string; deny: string }[];
};
type Snapshot = { version: number; guildId: string; createdAt: string; roles: StoredRole[]; channels: StoredChannel[] };

function findArchive(guild: Guild): TextChannel | undefined {
  const channel = guild.channels.cache.find((item) => item.type === ChannelType.GuildText &&
    item.name === archiveName && item.topic === archiveTopic);
  return channel?.type === ChannelType.GuildText ? channel : undefined;
}

async function findSnapshotMessage(channel: TextChannel) {
  const messages = await channel.messages.fetch({ limit: 30 });
  return messages.find((message) => message.author.id === channel.client.user.id &&
    message.attachments.some((attachment) => attachment.name === archiveFile));
}

export async function initializeStarWarsBackup(client: Client<true>): Promise<void> {
  const guild = client.guilds.cache.find((item) => item.name === STAR_WARS_GUILD_NAME);
  if (!guild || active.has(guild.id)) return;
  active.add(guild.id);
  try {
    const [roles, channels] = await Promise.all([
      client.rest.get(Routes.guildRoles(guild.id)) as Promise<StoredRole[]>,
      client.rest.get(Routes.guildChannels(guild.id)) as Promise<StoredChannel[]>,
      guild.channels.fetch(),
    ]);
    let archive = findArchive(guild);
    if (archive && await findSnapshotMessage(archive)) {
      console.log("[kkopya] Mevcut yapı yedeği korundu.");
      return;
    }
    // An existing archive without its backup is left intact for manual recovery.
    if (archive) {
      console.warn("[kkopya] Yedek kanalı var fakat yedek mesajı bulunamadı.");
      return;
    }
    const snapshot: Snapshot = {
      version: 1, guildId: guild.id, createdAt: new Date().toISOString(), roles,
      channels: channels.filter((channel) => supportedTypes.has(channel.type)),
    };
    if (!roles.length || !snapshot.channels.length) throw new Error("Sunucu listesi boş");
    archive = await guild.channels.create({
      name: archiveName, type: ChannelType.GuildText, topic: archiveTopic, reason,
      permissionOverwrites: [
        { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
        { id: client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.AttachFiles, PermissionFlagsBits.ReadMessageHistory] },
      ],
    });
    const saved = await archive.send({
      content: "Odyssey Star Wars yapı yedeği · " + snapshot.createdAt,
      files: [new AttachmentBuilder(Buffer.from(JSON.stringify(snapshot), "utf8"), { name: archiveFile })],
    });
    if (!saved.attachments.some((attachment) => attachment.name === archiveFile)) throw new Error("Yedek eki doğrulanamadı");
    console.log("[kkopya] Yapı yedeği kaydedildi: " + snapshot.channels.length + " kanal, " + roles.length + " rol kaydı.");
  } catch (error) {
    console.error("[kkopya] Yapı yedeği alınamadı:", error instanceof Error ? error.message : String(error));
  } finally {
    active.delete(guild.id);
  }
}

export const kkopyaCommand = new SlashCommandBuilder().setName("kkopya")
  .setDescription("Odyssey Star Wars yedeğinden eksik rolleri ve odaları geri getirir")
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator);

async function restoreSnapshot(guild: Guild, snapshot: Snapshot): Promise<string> {
  const rest = guild.client.rest;
  const [roles, channels] = await Promise.all([
    rest.get(Routes.guildRoles(guild.id)) as Promise<StoredRole[]>,
    rest.get(Routes.guildChannels(guild.id)) as Promise<StoredChannel[]>,
  ]);
  const roleIds = new Map([[snapshot.guildId, guild.id]]);
  const channelIds = new Map<string, string>();
  const usedRoleIds = new Set(snapshot.roles.filter((role) => roles.some((item) => item.id === role.id)).map((role) => role.id));
  const usedChannelIds = new Set(snapshot.channels.filter((channel) => channels.some((item) => item.id === channel.id)).map((channel) => channel.id));
  const failures: string[] = [];
  let roleCount = 0;
  let channelCount = 0;
  for (const role of [...snapshot.roles].sort((a, b) => a.position - b.position)) {
    if (role.id === snapshot.guildId) continue;
    const existing = roles.find((item) => item.id === role.id) ?? (!role.managed
      ? roles.find((item) => !item.managed && !usedRoleIds.has(item.id) && item.name === role.name)
      : undefined);
    if (existing) {
      roleIds.set(role.id, existing.id);
      usedRoleIds.add(existing.id);
      continue;
    }
    if (role.managed) continue;
    try {
      const added = await rest.post(Routes.guildRoles(guild.id), { reason, body: {
        name: role.name, color: role.color, permissions: role.permissions, hoist: role.hoist, mentionable: role.mentionable,
      } }) as StoredRole;
      roleIds.set(role.id, added.id);
      roleCount++;
    } catch {
      failures.push(role.name);
    }
  }
  const ordered = [...snapshot.channels].sort((a, b) => Number(b.type === ChannelType.GuildCategory) -
    Number(a.type === ChannelType.GuildCategory) || a.position - b.position);
  for (const channel of ordered) {
    const parent = channel.parent_id ? channelIds.get(channel.parent_id) : undefined;
    const existing = channels.find((item) => item.id === channel.id) ?? channels.find((item) =>
      !usedChannelIds.has(item.id) && item.name === channel.name && item.type === channel.type &&
      (item.parent_id ?? undefined) === parent && (!channel.parent_id || parent));
    if (existing) {
      channelIds.set(channel.id, existing.id);
      usedChannelIds.add(existing.id);
      continue;
    }
    const overwrites = (channel.permission_overwrites ?? []).map((entry) => ({
      ...entry, id: entry.type === 0 ? roleIds.get(entry.id) : entry.id,
    }));
    if ((channel.parent_id && !parent) || overwrites.some((entry) => !entry.id)) {
      failures.push(channel.name);
      continue;
    }
    const { name, type, topic, nsfw, bitrate, user_limit, position, rate_limit_per_user, video_quality_mode,
      default_auto_archive_duration, default_thread_rate_limit_per_user, default_sort_order, default_forum_layout } = channel;
    try {
      const added = await rest.post(Routes.guildChannels(guild.id), { reason, body: {
        name, type, topic, nsfw, bitrate, user_limit, position, rate_limit_per_user, video_quality_mode,
        default_auto_archive_duration, default_thread_rate_limit_per_user, default_sort_order, default_forum_layout,
        parent_id: parent, permission_overwrites: overwrites,
      } }) as StoredChannel;
      channelIds.set(channel.id, added.id);
      channelCount++;
    } catch {
      failures.push(channel.name);
    }
  }
  return roleCount + " eksik rol ve " + channelCount + " eksik kategori/kanal geri getirildi." +
    (failures.length ? " Aktarılamayanlar (" + failures.length + "): " + failures.join(", ").slice(0, 1200) : "");
}

export async function handleKkopyaCommand(interaction: ChatInputCommandInteraction): Promise<void> {
  const { guild } = interaction;
  if (!guild || guild.name !== STAR_WARS_GUILD_NAME || interaction.user.id !== guild.ownerId) {
    await interaction.reply({ content: "Bu komutu yalnızca Odyssey Star Wars sunucusunun sahibi kullanabilir.", flags: MessageFlags.Ephemeral });
    return;
  }
  if (active.has(guild.id)) {
    await interaction.reply({ content: "Yedek işlemi zaten devam ediyor.", flags: MessageFlags.Ephemeral });
    return;
  }
  active.add(guild.id);
  try {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await guild.channels.fetch();
    const archive = findArchive(guild);
    const message = archive && await findSnapshotMessage(archive);
    const attachment = message?.attachments.find((item) => item.name === archiveFile);
    if (!attachment) {
      await interaction.editReply("Kayıtlı yapı yedeği bulunamadı.");
      return;
    }
    const response = await fetch(attachment.url, { signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error("Yedek dosyası okunamadı");
    const snapshot = await response.json() as Snapshot;
    if (snapshot.version !== 1 || snapshot.guildId !== guild.id || !Array.isArray(snapshot.roles) || !Array.isArray(snapshot.channels)) {
      throw new Error("Yedek dosyası bu sunucuyla eşleşmiyor");
    }
    await interaction.editReply(await restoreSnapshot(guild, snapshot));
  } catch (error) {
    console.error("[kkopya] Geri yükleme başarısız:", error instanceof Error ? error.message : String(error));
    if (interaction.deferred) await interaction.editReply("Yedek okunamadı veya geri yükleme tamamlanamadı.");
  } finally {
    active.delete(guild.id);
  }
}
