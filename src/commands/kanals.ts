import {
  ChannelType, MessageFlags, PermissionFlagsBits, SlashCommandBuilder,
  type ChatInputCommandInteraction, type Role, type Guild,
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

const legacyRoleNames = new Set([
  "Onaylı Oluşum Hikayesi",
  "Onaylı Öğrenci Hikayesi",
  "Hogsmeade Mülakatına Girecek",
  "Yetkili Mülakatına Girecek",
  "Profesör Mülakatına Girecek",
  "Spor Kulübü Mülakatına Girecek",
  "Bakanlık Mülakatına Girecek",
  "Seherbaz Mülakatına Girecek",
  "Rol Mülakatına Giricek",
  "Rol Mülakatına Girecek",
  "Karanlık Mülakatına Giricek",
  "Karanlık Mülakatına Girecek",
  "Kulüp Mülakatına Girecek",
  "Diğer Mülakatlar",
  "Hogwarts Muhafızları",
  "Ravenclaw Sınıf Başkanı",
  "Ravenclaw",
  "Hufflepuff Sınıf Başkanı",
  "Hufflepuff",
  "Cadı",
  "Beta User",
  "Büyücü",
  "Evsiz Büyücü",
  "Aydınlık Lord",
  "Zümrüdüanka Yoldaşlığı Sorumlusu",
  "Zümrüdüanka Yoldaşlığı",
  "Stajyer Bakanlık Çalışanı",
  "Sihir Bakanlığı",
  "Merlin Nişanı",
  "Hogsmeade Sorumlusu",
  "Dükkan Sahibi",
  "Dükkân Sahibi",
  "Ev Sahibi",
  "Kulüp Sorumlusu",
  "Hane Sorumlusu",
  "Gryffindor Sınıf Başkanı",
  "Gryffindor",
  "Slytherin Sınıf Başkanı",
  "Slytherin",
  "Rol Üstadı",
  "Rol Ustası",
  "Kıdemli Rol Sahibi",
  "Rol Sahibi",
  "Stajyer Rol Sahibi",
  "Bakanlık Üst Yöneticisi",
  "Bakanlık Yöneticisi",
  "Bakanlık Sorumlusu",
  "Haftanın Bakanlık Üyesi",
  "Daire Başkanı",
  "Usta Bakanlık Çalışanı",
  "Kıdemli Bakanlık Çalışanı",
  "Tecrübeli Bakanlık Çalışanı",
  "Bakanlık Çalışanı",
  "Usta Ölüm Yiyen",
  "Kıdemli Ölüm Yiyen",
  "Ölüm Yiyen",
  "Ölüm Yiyen Kulu",
  "Kurt Adam",
  "Snatcher",
  "Karanlık Profesörü",
  "Karanlık Taraf",
  "Rol Üst Yöneticisi",
  "Rol Yöneticisi",
  "Rol Sorumlusu",
  "Haftanın Rol Sahibi",
  "Rol Denetmeni",
  "Rol Uzmanı",
  "Ordinaryus Profesör",
  "Uzman Profesör",
  "Kıdemli Profesör",
  "Profesör",
  "Stajyer Profesör",
  "Profesör Asistanı",
  "Karanlık Taraf Üst Yöneticisi",
  "Karanlık Taraf Yöneticisi",
  "Karanlık Taraf Sorumlusu",
  "Karanlık Lord",
  "Haftanın Karanlık Üyesi",
  "Ölüm Yiyen Generali",
  "Ölüm Yiyen Lideri",
  "Ölüm Yiyen Şefi",
  "Seherbaz Lideri",
  "Baş Seherbaz",
  "Seherbaz Şefi",
  "Usta Seherbaz",
  "Kıdemli Seherbaz",
  "Seherbaz",
  "Stajyer Seherbaz",
  "Seherbaz Profesörü",
  "Profesör Üst Yönetici",
  "Baş Profesör",
  "Yardımcı Baş Profesör",
  "Denetmen Profesör",
  "Haftanın Profesörü",
  "Genel Profesör",
  "Trainer Donator",
  "Donator",
  "Beginner Donator",
  "Hard RP+",
  "Seherbaz Üst Yönetici",
  "Seherbaz Yöneticisi",
  "Seherbaz Sorumlusu",
  "Haftanın Seherbazı",
  "Seherbaz Generali",
].map(normalizeRoleName));

const separatorNeighbors = [
  ["Onaylı Öğrenci Hikayesi","Hogsmeade Mülakatına Girecek"],
  ["Diğer Mülakatlar","Hogwarts Muhafızları"],
  ["Hufflepuff","Cadı"],
  ["Evsiz Büyücü","Aydınlık Lord"],
  ["Merlin Nişanı","Hogsmeade Sorumlusu"],
  ["Ev Sahibi","Kulüp Sorumlusu"],
  ["Hane Sorumlusu","Gryffindor Sınıf Başkanı"],
  ["Stajyer Rol Sahibi","Bakanlık Üst Yöneticisi"],
  ["Karanlık Taraf","Rol Üst Yöneticisi"],
  ["Profesör Asistanı","Karanlık Taraf Üst Yöneticisi"],
  ["Seherbaz Profesörü","Profesör Üst Yönetici"],
  ["Bronze VIP","Hard RP+"],
  ["Hard RP+","Seherbaz Üst Yönetici"],
] as const;

function normalizeRoleName(name: string): string {
  return name.normalize("NFKD").replace(/\p{M}/gu, "").replace(/^[^\p{L}\p{N}]+/u, "")
    .toLowerCase().replace(/ı/g, "i").replace(/\s+/g, " ").trim();
}

function isSeparator(name: string): boolean {
  return /^[-_─━–—−\s]{8,}$/u.test(name) && name.trim().length >= 8;
}

async function removeLegacyRoles(roles: Iterable<Role>, reason: string): Promise<string> {
  const ordered = [...roles].sort((a, b) => b.comparePositionTo(a));
  const names = ordered.map((role) => normalizeRoleName(role.name));
  const selected = ordered.filter((_role, index) => legacyRoleNames.has(names[index]));
  for (const [before, after] of separatorNeighbors) {
    const index = names.indexOf(normalizeRoleName(before));
    if (index >= 0 && names[index + 2] === normalizeRoleName(after) && isSeparator(ordered[index + 1].name)) {
      selected.push(ordered[index + 1]);
    }
  }
  const phoenix = names.indexOf(normalizeRoleName("Zümrüdüanka Yoldaşlığı"));
  if (phoenix >= 0 && isSeparator(ordered[phoenix + 1]?.name ?? "") && isSeparator(ordered[phoenix + 2]?.name ?? "")) {
    selected.push(ordered[phoenix + 1], ordered[phoenix + 2]);
  }

  const failures: string[] = [];
  let removed = 0;
  for (const role of new Set(selected)) {
    if (!role.editable) {
      failures.push(role.name);
      continue;
    }
    try {
      await role.delete(reason);
      removed++;
    } catch (error) {
      failures.push(role.name);
      console.error("[/kanals] Rol silinemedi:", role.id, error);
    }
  }
  return removed + " eski rol silindi." + (failures.length ? " Silinemeyen roller: " + failures.join(", ").slice(0, 320) : "");
}

function accessName(name: string): string {
  return normalizeRoleName(name).replace(/[^a-z0-9]+/g, " ").trim();
}

const privateWhitelistCategories = new Set([
  "yetkili", "yetkili odaları", "yetkili kanalları", "yönetim", "yönetim odaları", "yönetim kanalları",
  "yetkili ve yönetim", "kayıt odaları", "kayıtsız oyuncular", "özel odalar",
].map(accessName));
const playerWhitelistCategories = new Set([
  "Odyssey Starwars", "Odyssey Star Wars", "Kurallar", "Bilgilendirme", "Başvuru Odaları", "Başvurular",
  "Whitelist Oyuncular", "Metin Kanalları", "Sesli Kanallar", "Ses Kanalları", "Karakter Gelişimi ve Hikâye",
  "Alım Odaları", "Genel Odalar", "Sistemler", "İstek & Öneri", "Rol Duyuru",
  "Karakter Gelişimi", "Karakter Hikâyeleri", "CK Mezarlığı",
].map(accessName));
const picturedSupportRooms = new Set([
  "uyarı-sildirme", "yetkili-şikayet", "alınabilecek-hatalar", "destek", "bakılan-destekler",
  "Destek Sohbet", "Destek Bekleme", "Destek Odası 1", "Destek Odası 2", "Destek Odası 3", "Destek Odası 4",
].map(accessName));
const logRoom = /(?:^| )(?:logs?|loglari|logu|loglar)(?: |$)/;

async function restrictWhitelistChannels(guild: Guild, roles: Iterable<Role>): Promise<string> {
  const matches = [...roles].filter((role) => normalizeRoleName(role.name) === "whitelist");
  if (matches.length !== 1) return "WHİTELİST izinleri uygulanamadı. Bir tane WHİTELİST rolü bulunmalı.";
  const [role] = matches;
  if (role.permissions.has(PermissionFlagsBits.Administrator)) {
    return "WHİTELİST rolünde Yönetici izni açık olduğu için kanallar gizlenemedi.";
  }
  const channels = await guild.channels.fetch();
  const welcomeId = findStarWarsWelcomeChannel(guild)?.id;
  const planetNames = new Set(planets.flatMap((planet) => [accessName(planet.name), accessName(planet.legacy)]));
  const ordered = [...channels.values()].sort((first, second) =>
    Number(second?.type === ChannelType.GuildCategory) - Number(first?.type === ChannelType.GuildCategory));
  let visible = 0;
  let hidden = 0;
  const failures: string[] = [];
  for (const channel of ordered) {
    if (!channel || channel.isThread()) continue;
    const name = accessName(channel.name);
    const category = channel.type === ChannelType.GuildCategory ? name : accessName(channel.parent?.name ?? "");
    const isWelcome = channel.id === welcomeId;
    const restricted = !isWelcome && (privateWhitelistCategories.has(category) || logRoom.test(category) || logRoom.test(name));
    const everyone = channel.permissionsFor(guild.roles.everyone)?.has(PermissionFlagsBits.ViewChannel, false);
    const isIntendedPlayerRoom = isWelcome || planetNames.has(category) || playerWhitelistCategories.has(category) ||
      (category === "destek odalari" && (channel.type === ChannelType.GuildCategory || picturedSupportRooms.has(name)));
    const permitted = !restricted && (everyone || isIntendedPlayerRoom);
    if (!restricted && !permitted) continue;

    try {
      const overwrite = channel.permissionOverwrites.cache.get(role.id);
      const current = permitted ? overwrite?.allow : overwrite?.deny;
      if (!current?.has(PermissionFlagsBits.ViewChannel, false)) {
        await channel.permissionOverwrites.edit(role, { ViewChannel: permitted }, { reason: "/kanals WHİTELİST kanal görünürlüğü" });
      }
      if (permitted) visible++;
      else hidden++;
    } catch (error) {
      failures.push(channel.name);
      console.error("[/kanals] WHİTELİST izni uygulanamadı:", channel.id, error);
    }
  }
  const outcome = "WHİTELİST için " + visible + " kategori/oda açık, " + hidden + " kategori/oda gizli.";
  return failures.length ? outcome + " Uygulanamadı: " + failures.join(", ").slice(0, 300) : outcome;
}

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
  .setDescription("Star Wars düzenini kurar ve seçili eski rolleri temizler")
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
    const roleCleanup = await removeLegacyRoles(roles.values(), "Odyssey Star Wars: /kanals eski rol temizliği");
    const whitelistAccess = await restrictWhitelistChannels(guild, roles.values()).catch((error) => {
      console.error("[/kanals] WHİTELİST izinleri uygulanamadı:", error);
      return "WHİTELİST izinleri uygulanamadı.";
    });
    await interaction.editReply(summary + extra + "\n" + newcomerAccess + "\n" + whitelistAccess + "\n" + roleCleanup + details.slice(0, 300));
  } finally {
    running.delete(guild.id);
  }
}
