import { REST, Routes, SlashCommandBuilder } from "discord.js";
import type { Client } from "discord.js";
import { ayarlaCommand, STAR_WARS_GUILD_NAME } from "./events/auto-role.js";
import { kkopyaCommand } from "./commands/kkopya.js";
import { kanalsCommand } from "./commands/kanals.js";
import { ekleCommand } from "./commands/ekle.js";
import { voiceTimeCommand } from "./events/voice-time-tracker.js";

// Yeni komutlar buraya eklenecek (SlashCommandBuilder ile tanımlanıp, altta
// "commands" dizisine ve index.ts'deki interaction yönlendirmesine eklenmeli).
const pingCommand = new SlashCommandBuilder()
  .setName("ping")
  .setDescription("Botun çalışıp çalışmadığını test eder");

const ticketPanelCommand = new SlashCommandBuilder()
  .setName("ticketpanel")
  .setDescription("Bu kanala destek talebi (ticket) panelini gönderir (Sadece Yetkili)");

const topAllCommand = new SlashCommandBuilder()
  .setName("topall")
  .setDescription("Kim kaç ticket kapattı, listeler (Sadece Yönetim Şefi)");

const topResetCommand = new SlashCommandBuilder()
  .setName("topsıfırla")
  .setDescription("Ticket kapatma istatistiklerini sıfırlar (Sadece Yönetim Şefi)");

const kayitCommand = new SlashCommandBuilder()
  .setName("kayıt")
  .setDescription("Bir kullanıcıyı whitelist'e kaydeder (Sadece Yetkili Ekibi)")
  .addUserOption((option) =>
    option.setName("kişi").setDescription("Kayıt edilecek kişi").setRequired(true)
  )
  .addStringOption((option) =>
    option.setName("isim").setDescription("Kişinin ismi").setRequired(true)
  );

const analizCommand = new SlashCommandBuilder()
  .setName("analiz")
  .setDescription("Bir rol metnini yapay zeka ile analiz eder (Sadece yetkili roller)")
  .addStringOption((option) =>
    option.setName("metin").setDescription("Analiz edilecek rol metni").setRequired(true)
  );

const hikayeAnalizCommand = new SlashCommandBuilder()
  .setName("hikayeanaliz")
  .setDescription("Bir karakter hikayesini yapay zeka ile analiz eder (Sadece yetkili roller)")
  .addStringOption((option) =>
    option.setName("hikaye").setDescription("Analiz edilecek karakter hikayesi (kısa hikayeler için)").setRequired(false)
  )
  .addAttachmentOption((option) =>
    option.setName("dosya").setDescription("Uzun hikayeler için .txt dosyası yükle").setRequired(false)
  );

const silCommand = new SlashCommandBuilder()
  .setName("sil")
  .setDescription("Bu kanaldan belirtilen sayıda mesajı siler (Sadece Kurucu/Yetkili Ekibi)")
  .addIntegerOption((option) =>
    option
      .setName("sayı")
      .setDescription("Silinecek mesaj sayısı (1-100)")
      .setRequired(true)
      .setMinValue(1)
      .setMaxValue(100)
  );

const cekilisCommand = new SlashCommandBuilder()
  .setName("çekiliş")
  .setDescription("Katılma butonlu bir çekiliş paneli açar (Sadece Kurucu)")
  .addStringOption((option) =>
    option
      .setName("ödül")
      .setDescription("Çekilişte verilecek ödül / panelde gösterilecek yazı")
      .setRequired(true)
  )
  .addIntegerOption((option) =>
    option
      .setName("saat")
      .setDescription("Çekilişin kaç saat sonra biteceği")
      .setMinValue(0)
      .setMaxValue(720)
      .setRequired(false)
  )
  .addIntegerOption((option) =>
    option
      .setName("dakika")
      .setDescription("Çekilişin kaç dakika sonra biteceği")
      .setMinValue(0)
      .setMaxValue(59)
      .setRequired(false)
  );

const kaktifCommand = new SlashCommandBuilder()
  .setName("kaktif")
  .setDescription("Kayıtların aktif olduğunu duyuran bir panel gönderir (Sadece yetkili roller)");

const ALL_COMMANDS = [
  pingCommand.toJSON(),
  ticketPanelCommand.toJSON(),
  topAllCommand.toJSON(),
  topResetCommand.toJSON(),
  kayitCommand.toJSON(),
  voiceTimeCommand.toJSON(),
  analizCommand.toJSON(),
  hikayeAnalizCommand.toJSON(),
  silCommand.toJSON(),
  cekilisCommand.toJSON(),
  kaktifCommand.toJSON(),
  ekleCommand.toJSON(),
];

function commandsForGuild(guildName: string | undefined) {
  return guildName === STAR_WARS_GUILD_NAME ? [...ALL_COMMANDS, ayarlaCommand.toJSON(), kanalsCommand.toJSON(), kkopyaCommand.toJSON()] : ALL_COMMANDS;
}

/** Sadece tek bir sunucuya komutları kaydeder (bota yeni sunucu eklendiğinde kullanılır). */
export async function registerCommandsForGuild(client: Client, guildId: string): Promise<void> {
  const token = process.env.DISCORD_TOKEN!;
  const rest = new REST({ version: "10" }).setToken(token);
  const clientId = client.application?.id;
  if (!clientId) {
    console.error("Client ID bulunamadı, komutlar kaydedilemedi.");
    return;
  }
  try {
    await rest.put(Routes.applicationGuildCommands(clientId, guildId), { body: commandsForGuild(client.guilds.cache.get(guildId)?.name) });
    console.log(`Sunucu ${guildId} için komutlar kaydedildi.`);
  } catch (err) {
    console.error(`Sunucu ${guildId} için komut kaydı başarısız:`, err);
  }
}

export async function registerCommands(client: Client): Promise<void> {
  const token = process.env.DISCORD_TOKEN!;
  const rest = new REST({ version: "10" }).setToken(token);
  const guilds = client.guilds.cache;

  if (guilds.size === 0) {
    console.log("Hiç sunucu bulunamadı — komutlar kaydedilemedi.");
    return;
  }

  const clientId = client.application?.id;
  if (!clientId) {
    console.error("Client ID bulunamadı, komutlar kaydedilemedi.");
    return;
  }

  for (const guild of guilds.values()) {
    try {
      await rest.put(Routes.applicationGuildCommands(clientId, guild.id), { body: commandsForGuild(guild.name) });
      console.log(`"${guild.name}" sunucusuna komutlar kaydedildi.`);
    } catch (err) {
      console.error(`"${guild.name}" sunucusuna komut kaydı başarısız:`, err);
    }
  }
}
