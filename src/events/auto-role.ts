import {
  ChannelType, Client, GuildMember, MessageFlags, PermissionFlagsBits, SlashCommandBuilder,
  type ChatInputCommandInteraction, type Guild,
} from "discord.js";
import { NEW_PLAYER_ROLE_NAME, findRoleByName } from "../lib/permissions.js";

export const STAR_WARS_GUILD_NAME = "Odyssey Star Wars";
const newcomerTextChannels = new Set(["hos geldin", "kayit bilgi", "kayit yardim"]);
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

export async function handleAyarlaCommand(interaction: ChatInputCommandInteraction): Promise<void> {
  const { guild } = interaction;
  if (!guild || guild.name !== STAR_WARS_GUILD_NAME ||
      !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    await interaction.reply({ content: "Bu komutu Odyssey Star Wars yöneticileri kullanabilir.", flags: MessageFlags.Ephemeral });
    return;
  }
  if (configuringGuilds.has(guild.id)) {
    await interaction.reply({ content: "Ayarlar zaten uygulanıyor.", flags: MessageFlags.Ephemeral });
    return;
  }

  configuringGuilds.add(guild.id);
  try {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await guild.roles.fetch();
    const role = findNewcomerRole(guild);
    const bot = guild.members.me ?? await guild.members.fetchMe();
    if (!role || !role.editable || role.permissions.has(PermissionFlagsBits.Administrator) ||
        !bot.permissions.has([PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageRoles])) {
      await interaction.editReply("NO-WHİTELİST rolü mevcut, Yönetici izni kapalı ve bot rolünün altında olmalı. Botta Rolleri Yönet ve Kanalları Yönet izinleri gerekli.");
      return;
    }

    const channels = await guild.channels.fetch();
    const registrationCategory = channels.find((channel) => channel?.type === ChannelType.GuildCategory &&
      normalizeName(channel.name) === "kayitsiz oyuncular");
    const announcementCategory = channels.find((channel) => channel?.type === ChannelType.GuildCategory &&
      normalizeName(channel.name) === "duyuru ve kurallar");
    if (!registrationCategory || !announcementCategory) {
      await interaction.editReply("Önce /ekle ile Kayıtsız Oyuncular ve Duyuru ve Kurallar kategorilerini kur.");
      return;
    }
    const welcome = channels.find((channel) => channel?.type === ChannelType.GuildText &&
      channel.parentId === registrationCategory.id && normalizeName(channel.name) === "hos geldin");
    if (!welcome || welcome.type !== ChannelType.GuildText) {
      await interaction.editReply("Kayıtsız Oyuncular altında hoş-geldin kanalı bulunamadı. Önce /ekle çalıştır.");
      return;
    }

    const failures: string[] = [];
    let allowedCount = 0;
    let registrationVoiceCount = 0;
    const reason = "Star Wars NO-WHİTELİST kanal erişimi: /ayarla";
    const textAccess = { ViewChannel: true, ReadMessageHistory: true };
    const voiceAccess = { ViewChannel: true, Connect: true };
    for (const channel of channels.values()) {
      if (!channel || channel.isThread() || channel.type === ChannelType.GuildCategory || channel.id === welcome.id) continue;
      const isVoice = channel.type === ChannelType.GuildVoice || channel.type === ChannelType.GuildStageVoice;
      const isRegistrationVoice = isVoice && (channel.parentId === registrationCategory.id ||
        /(^| )kayit( |$)/.test(normalizeName(channel.name)));
      const isAllowedText = channel.type === ChannelType.GuildText &&
        ((channel.parentId === registrationCategory.id && newcomerTextChannels.has(normalizeName(channel.name))) ||
          channel.parentId === announcementCategory.id);
      const settings = isRegistrationVoice ? voiceAccess : isAllowedText ? textAccess : { ViewChannel: false };
      try {
        const overwrite = channel.permissionOverwrites.cache.get(role.id);
        const unchanged = Object.entries(settings).every(([permission, value]) => {
          const flag = PermissionFlagsBits[permission as keyof typeof PermissionFlagsBits];
          return (value ? overwrite?.allow : overwrite?.deny)?.has(flag, false);
        });
        if (!unchanged) await channel.permissionOverwrites.edit(role, settings, { reason });
        if (isRegistrationVoice) registrationVoiceCount++;
        if (isRegistrationVoice || isAllowedText) allowedCount++;
      } catch (error) {
        failures.push(channel.name);
        console.error("[/ayarla] Kanal izni uygulanamadı:", channel.id, error);
      }
    }
    if (failures.length) {
      await interaction.editReply("Bazı kanallar ayarlanamadı. Botun kanal izinlerini kontrol edip tekrar çalıştır: " + failures.join(", ").slice(0, 1500));
      return;
    }
    if (!registrationVoiceCount) {
      await guild.channels.create({
        name: "Kayıt Bekleme", type: ChannelType.GuildVoice, parent: registrationCategory.id, reason,
        permissionOverwrites: [
          ...registrationCategory.permissionOverwrites.cache.filter((entry) => entry.id !== role.id).values(),
          { id: role.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect] },
        ],
      });
      allowedCount++;
    }
    await welcome.permissionOverwrites.edit(role, textAccess, { reason });
    await interaction.editReply("NO-WHİTELİST için " + (allowedCount + 1) + " kanal açık. Yeni üyelere bu rol verilecek.");
  } finally {
    configuringGuilds.delete(guild.id);
  }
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
          normalizeName(channel.name) === "hos geldin" &&
          channel.parent && normalizeName(channel.parent.name) === "kayitsiz oyuncular" &&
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
