import {
  ChannelType, MessageFlags, PermissionFlagsBits, SlashCommandBuilder,
  type ChatInputCommandInteraction,
} from "discord.js";
import { applyStarWarsNewcomerAccess, STAR_WARS_GUILD_NAME } from "../events/auto-role.js";
import { findStarWarsWelcomeChannel } from "../events/invite-tracker.js";

const applicationEmojis = new Map(Object.entries({
  "başvuru-sonuç": "📬",
  "yetkili-başvuru": "🛡️",
  "kashyyyk-başvuru": "🌳",
  "corellia-başvuru": "🪐",
  "coruscant-başvuru": "🏙️",
  "ilum-başvuru": "❄️",
  "dantooine-başvuru": "🌾",
  "mustafar-başvuru": "🌋"
}));

const planets = [
  { name: "Corellia", legacy: "Corellia • Tarafsız Bölge", text: ["💱", "corellia-ticaret"], voice: ["🛬", "Koronet Uzay Limanı"] },
  { name: "Coruscant", legacy: "Coruscant • İmparatorluk Gezegeni", text: ["📡", "imparatorluk-emirleri"], voice: ["🏙️", "İmparatorluk Komuta Odası"] },
  { name: "Ilum", legacy: "Ilum • Kaynak Gezegeni", text: ["💎", "ilum-kaynak-seferleri"], voice: ["❄️", "Kristal Mağaraları"] },
  { name: "Dantooine", legacy: "Dantooine • Direniş Karargâhı", text: ["🎯", "direniş-görevleri"], voice: ["🛖", "Direniş Karargâhı"] },
  { name: "Mustafar", legacy: "Mustafar • Kaynak Gezegeni", text: ["⛏️", "mustafar-kaynak-seferleri"], voice: ["🌋", "Lav Rafinerisi"] },
  { name: "Kashyyyk", legacy: "Kashyyyk • Kaynak Gezegeni", text: ["🌿", "kashyyyk-kaynak-seferleri"], voice: ["🌳", "Wookiee Köyü"] },
] as const;
const commonText = [["📌", "bilgilendirme"], ["📜", "kurallar"], ["📢", "duyurular"], ["💬", "sohbet"]] as const;
const commonVoice = [["🎙️", "Sohbet Odası"], ["🛰️", "Toplantı Odası"]] as const;
const running = new Set<string>();

export const kanalsCommand = new SlashCommandBuilder()
  .setName("kanals")
  .setDescription("Gezegenleri kurar ve başvuru kanallarına emoji ekler")
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator);

export async function handleKanalsCommand(interaction: ChatInputCommandInteraction): Promise<void> {
  const { guild } = interaction;
  if (!guild || guild.name !== STAR_WARS_GUILD_NAME ||
      !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    await interaction.reply({ content: "Bu komutu Odyssey Star Wars yöneticileri kullanabilir.", flags: MessageFlags.Ephemeral });
    return;
  }
  if (running.has(guild.id)) {
    await interaction.reply({ content: "Gezegen odaları zaten kuruluyor.", flags: MessageFlags.Ephemeral });
    return;
  }

  running.add(guild.id);
  try {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const bot = guild.members.me ?? await guild.members.fetchMe();
    if (!bot.permissions.has(PermissionFlagsBits.ManageChannels)) {
      await interaction.editReply("Bot rolüne Kanalları Yönet izni gerekli.");
      return;
    }
    const channels = await guild.channels.fetch();
    const roles = await guild.roles.fetch();
    const newcomer = roles.find((role) => role.name.normalize("NFKD").replace(/\p{M}/gu, "")
      .toLowerCase().replace(/ı/g, "i").replace(/[^a-z0-9]+/g, " ").trim() === "no whitelist");
    const failures: string[] = [];
    const reason = "Odyssey Star Wars: /kanals gezegen kurulumu";
    let categoriesCreated = 0;
    let categoriesRenamed = 0;
    let roomsCreated = 0;

    for (const planet of planets) {
      const categories = channels.filter((channel) => channel?.type === ChannelType.GuildCategory);
      let category = categories.find((channel) => channel?.name === planet.name);
      try {
        if (!category) {
          category = categories.find((channel) => channel?.name === planet.legacy);
          if (category) {
            await category.setName(planet.name, reason);
            categoriesRenamed++;
          } else {
            category = await guild.channels.create({
              name: planet.name, type: ChannelType.GuildCategory, reason,
              permissionOverwrites: newcomer ? [{ id: newcomer.id, deny: [PermissionFlagsBits.ViewChannel] }] : undefined,
            });
            categoriesCreated++;
          }
        }
      } catch (error) {
        failures.push(planet.name);
        console.error("[/kanals] Kategori kurulamadı:", planet.name, error);
        continue;
      }
      if (!category || category.type !== ChannelType.GuildCategory) continue;

      const existing = channels.filter((channel) => channel?.parentId === category.id);
      const oldOverwrite = newcomer && category.permissionOverwrites.cache.get(newcomer.id);
      const permissionOverwrites = newcomer ? [
        ...category.permissionOverwrites.cache.filter((entry) => entry.id !== newcomer.id).values(),
        {
          id: newcomer.id,
          allow: (oldOverwrite ? oldOverwrite.allow.bitfield : 0n) & ~PermissionFlagsBits.ViewChannel,
          deny: (oldOverwrite ? oldOverwrite.deny.bitfield : 0n) | PermissionFlagsBits.ViewChannel,
        },
      ] : undefined;
      const rooms = [
        ...[...commonText, planet.text].map(([emoji, name]) => ({ emoji, name, type: ChannelType.GuildText as const })),
        ...[...commonVoice, planet.voice].map(([emoji, name]) => ({ emoji, name, type: ChannelType.GuildVoice as const })),
      ];
      for (const { emoji, name, type } of rooms) {
        const fullName = type === ChannelType.GuildText ? emoji + "│" + name : emoji + " │ " + name;
        if (existing.some((channel) => channel?.type === type && channel.name.split("│").pop()?.trim() === name)) continue;
        try {
          await guild.channels.create({ name: fullName, type, parent: category.id, permissionOverwrites, reason });
          roomsCreated++;
        } catch (error) {
          failures.push(planet.name + " / " + name);
          console.error("[/kanals] Oda kurulamadı:", planet.name, name, error);
        }
      }
    }
    let applicationsRenamed = 0;
    for (const channel of channels.values()) {
      if (channel?.type !== ChannelType.GuildText ||
          channel.parent?.name.trim().toLocaleLowerCase("tr-TR") !== "başvuru odaları") continue;
      const name = channel.name.toLocaleLowerCase("tr-TR").replace(/^[^\p{L}\p{N}]+/u, "");
      const emoji = applicationEmojis.get(name);
      if (!emoji) continue;
      const decoratedName = emoji + "│" + name;
      if (channel.name === decoratedName) continue;
      try {
        await channel.setName(decoratedName, reason);
        applicationsRenamed++;
      } catch (error) {
        failures.push(channel.name);
        console.error("[/kanals] Başvuru kanalı güncellenemedi:", channel.id, error);
      }
    }
    const welcome = findStarWarsWelcomeChannel(guild);
    const extra = "\n" + applicationsRenamed + " başvuru kanalına emoji eklendi.\n" +
      (welcome ? "GIF’li giriş ve çıkış panelleri: " + welcome : "Kayıt Odaları altında hoşgeldin kanalı bulunamadı.");
    const summary = categoriesCreated + " kategori açıldı, " + categoriesRenamed + " kategori yeniden adlandırıldı ve " + roomsCreated + " oda açıldı.";
    const details = failures.length ? "\nTamamlanamadı: " + failures.join(", ").slice(0, 1400) : "";
    const newcomerAccess = await applyStarWarsNewcomerAccess(guild).catch((error) => {
      console.error("[/kanals] NO-WHİTELİST izinleri uygulanamadı:", error);
      return "NO-WHİTELİST izinleri uygulanamadı.";
    });
    await interaction.editReply(summary + extra + "\n" + newcomerAccess + details.slice(0, 700));
  } finally {
    running.delete(guild.id);
  }
}
