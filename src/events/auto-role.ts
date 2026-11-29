import {
  ChannelType, Client, GuildMember, MessageFlags, PermissionFlagsBits, SlashCommandBuilder,
  type ChatInputCommandInteraction, type Guild, type GuildBasedChannel,
} from "discord.js";
import { NEW_PLAYER_ROLE_NAME, findRoleByName } from "../lib/permissions.js";

export const STAR_WARS_GUILD_NAME = "Odyssey Star Wars";
const configuringGuilds = new Set<string>();

function normalizeName(name: string): string {
  return name.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/ı/g, "i").replace(/[^a-z0-9]+/g, " ").trim();
}

function findNewcomerRole(guild: Guild) {
  return guild.roles.cache.find((role) => normalizeName(role.name) === "no whitelist");
}

export const ayarlaCommand = new SlashCommandBuilder()
  .setName("ayarla")
  .setDescription("Star Wars kayıt kanallarını ve yeni üye rolünü ayarlar")
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator);

const registrationText = new Set(["hosgeldin", "bilgi", "sohbet", "kayit formu"]);
const rulesText = new Set(["discord kurallari", "sunucu kurallari", "pazar kurallari"]);
const expectedChannels = [
  ...registrationText, "kayit bekleme", "kayit 1", "kayit 2", "kayit 3", "kayit 4", ...rulesText, "duyuru",
];

function newcomerChannelKey(channel: GuildBasedChannel): string | undefined {
  const category = normalizeName(channel.parent?.name ?? "");
  const name = normalizeName(channel.name);
  if (channel.type === ChannelType.GuildVoice && category === "kayit odalari") {
    if (name === "kayit bekleme") return name;
    const match = /^kayit(?:odasi)?([1-4])$/.exec(name.replace(/ /g, ""));
    return match ? "kayit " + match[1] : undefined;
  }
  if (channel.type !== ChannelType.GuildText && channel.type !== ChannelType.GuildAnnouncement) return;
  if (category === "kayit odalari") {
    const key = name === "hos geldin" ? "hosgeldin" : name;
    return registrationText.has(key) ? key : undefined;
  }
  if (category === "kurallar" && rulesText.has(name)) return name;
  if (category === "bilgilendirme" && name === "duyuru") return name;
}

export async function applyStarWarsNewcomerAccess(guild: Guild): Promise<string> {
  if (guild.name !== STAR_WARS_GUILD_NAME) return "Bu ayar Odyssey Star Wars sunucusuna özel.";
  if (configuringGuilds.has(guild.id)) return "NO-WHİTELİST izinleri zaten uygulanıyor.";
  configuringGuilds.add(guild.id);
  try {
    await guild.roles.fetch();
    const role = findNewcomerRole(guild);
    const bot = guild.members.me ?? await guild.members.fetchMe();
    if (!role || !role.editable || role.permissions.has(PermissionFlagsBits.Administrator) ||
        !bot.permissions.has([PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageRoles])) {
      return "NO-WHİTELİST rolü bot rolünün altında olmalı ve Yönetici izni kapalı olmalı. Botta Rolleri Yönet ve Kanalları Yönet izinleri gerekli.";
    }
    const channels = await guild.channels.fetch();
    const managed = channels.filter((channel) => channel && !channel.isThread() && channel.type !== ChannelType.GuildCategory);
    const allowed = new Map<string, string>();
    for (const channel of managed.values()) {
      if (!channel) continue;
      const key = newcomerChannelKey(channel);
      if (!key) continue;
      if (allowed.has(key)) return "Aynı kayıt kanalı birden fazla eşleşti: " + key;
      allowed.set(key, channel.id);
    }
    const missing = expectedChannels.filter((key) => !allowed.has(key));
    if (missing.length) return "NO-WHİTELİST izinleri uygulanmadı. Bulunamayan kanallar: " + missing.join(", ");

    const permittedIds = new Set(allowed.values());
    const failures: string[] = [];
    const reason = "Odyssey Star Wars NO-WHİTELİST kanal erişimi";
    const welcomeId = allowed.get("hosgeldin");
    for (const channel of [...managed.values()].sort((a, b) => Number(a?.id === welcomeId) - Number(b?.id === welcomeId))) {
      if (!channel || channel.isThread() || channel.type === ChannelType.GuildCategory) continue;
      if (channel.id === welcomeId && failures.length) continue;
      const show = permittedIds.has(channel.id);
      const settings = !show ? { ViewChannel: false } : channel.type === ChannelType.GuildVoice
        ? { ViewChannel: true, Connect: true } : { ViewChannel: true, ReadMessageHistory: true };
      try {
        const overwrite = channel.permissionOverwrites.cache.get(role.id);
        const unchanged = Object.entries(settings).every(([permission, value]) => {
          const flag = PermissionFlagsBits[permission as keyof typeof PermissionFlagsBits];
          return (value ? overwrite?.allow : overwrite?.deny)?.has(flag, false);
        });
        if (!unchanged) await channel.permissionOverwrites.edit(role, settings, { reason });
      } catch (error) {
        failures.push(channel.name);
        console.error("[oto-rol] Kanal izni uygulanamadı:", channel.id, error);
      }
    }
    return failures.length
      ? "NO-WHİTELİST izinleri tamamlanamadı: " + failures.join(", ").slice(0, 750)
      : "NO-WHİTELİST rolü yalnızca seçili " + permittedIds.size + " kanalı görebilir. Yeni üyelere bu rol verilecek.";
  } finally {
    configuringGuilds.delete(guild.id);
  }
}

export async function handleAyarlaCommand(interaction: ChatInputCommandInteraction): Promise<void> {
  const { guild } = interaction;
  if (!guild || guild.name !== STAR_WARS_GUILD_NAME ||
      !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    await interaction.reply({ content: "Bu komutu Odyssey Star Wars yöneticileri kullanabilir.", flags: MessageFlags.Ephemeral });
    return;
  }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  await interaction.editReply(await applyStarWarsNewcomerAccess(guild));
}

export function registerAutoRole(client: Client): void {
  client.on("guildMemberAdd", async (member: GuildMember) => {
    try {
      const guild = member.guild;
      const isStarWars = guild.name === STAR_WARS_GUILD_NAME;
      if (isStarWars && member.user.bot) return;
      const roleName = isStarWars ? "NO-WHİTELİST" : NEW_PLAYER_ROLE_NAME;
      const role = isStarWars ? findNewcomerRole(guild) : findRoleByName(guild, roleName);
      if (!role) {
        console.warn(
          `[oto-rol] "${roleName}" rolü bulunamadı, ${member.user.tag} adlı üyeye rol verilemedi. Bu isimde bir rol oluşturduğundan emin ol.`
        );
        return;
      }
      if (isStarWars) {
        const configured = guild.channels.cache.some((channel) => channel.type === ChannelType.GuildText &&
          newcomerChannelKey(channel) === "hosgeldin" &&
          channel.permissionOverwrites.cache.get(role.id)?.allow.has(PermissionFlagsBits.ViewChannel, false));
        if (!configured) return;
      }
      await member.roles.add(role);
      console.log(`[oto-rol] ${member.user.tag} kullanıcısına "${roleName}" rolü verildi.`);
    } catch (err) {
      console.error("[oto-rol] Rol verilemedi:", err);
    }
  });
}
