import { Client, GatewayIntentBits, Events } from "discord.js";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { registerCommands, registerCommandsForGuild } from "./deploy-commands.js";
import {
  handleTicketPanelCommand,
  handleTicketCategorySelect,
  handleTicketCloseButton,
  handleTicketClaimButton,
  handleTicketAddMemberButton,
  handleTicketAddMemberSelect,
  handleTopAllCommand,
  handleTopResetCommand,
  TICKET_SELECT_ID,
  TICKET_CLOSE_PREFIX,
  TICKET_CLAIM_PREFIX,
  TICKET_ADD_MEMBER_BUTTON_PREFIX,
  TICKET_ADD_MEMBER_SELECT_PREFIX,
} from "./commands/ticket.js";
import { handleAyarlaCommand, registerAutoRole } from "./events/auto-role.js";
import { registerVoiceWaitingRoom } from "./events/voice-waiting-room.js";
import { registerGreeting } from "./events/greeting.js";
import { registerInviteTracker } from "./events/invite-tracker.js";
import { registerIpPanel } from "./events/ip-panel.js";
import { registerAntiSpam } from "./events/anti-spam.js";
import { registerGeminiChat } from "./events/gemini-chat.js";
import { registerProfanityFilter } from "./events/profanity-filter.js";
import { registerVoiceTimeTracker, handleVoiceTimeCommand } from "./events/voice-time-tracker.js";
import { handleKayitCommand } from "./commands/kayit.js";
import { handleKaktifCommand } from "./commands/kaktif.js";
import { handleAnalizCommand } from "./commands/analiz.js";
import { handleHikayeAnalizCommand } from "./commands/hikayeanaliz.js";
import { handleEkleCommand } from "./commands/ekle.js";
import { handleKkopyaCommand, initializeStarWarsBackup } from "./commands/kkopya.js";
import { handleKanalsCommand } from "./commands/kanals.js";
import { handleSilCommand } from "./commands/sil.js";
import { registerRolOnayReview } from "./events/rol-onay-review.js";
import {
  handleCekilisCommand,
  handleCekilisJoinButton,
  handleCekilisEndButton,
  CEKILIS_JOIN_PREFIX,
  CEKILIS_END_PREFIX,
} from "./commands/cekilis.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

const token = process.env.DISCORD_TOKEN;
if (!token) {
  console.error("❌ DISCORD_TOKEN ortam değişkeni tanımlı değil.");
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildVoiceStates,
  ],
});

client.once(Events.ClientReady, async (readyClient) => {
  console.log(`✅ Giriş yapıldı: ${readyClient.user.tag}`);
  await registerCommands(client);
  void initializeStarWarsBackup(readyClient);

  try {
    const bannerPath = join(__dirname, "..", "assets", "banner.gif");
    const bannerBuffer = readFileSync(bannerPath);
    await readyClient.user.setBanner(bannerBuffer);
    console.log("🖼️ Bot banner'ı ayarlandı.");
  } catch (err) {
    console.error("⚠️ Banner ayarlanamadı:", err);
  }

  try {
    const avatarPath = join(__dirname, "..", "assets", "avatar.gif");
    const avatarBuffer = readFileSync(avatarPath);
    await readyClient.user.setAvatar(avatarBuffer);
    console.log("🖼️ Bot avatarı ayarlandı.");
  } catch (err) {
    console.error("⚠️ Avatar ayarlanamadı:", err);
  }
});

client.on(Events.GuildCreate, async (guild) => {
  console.log(`➕ Yeni sunucuya eklendim: "${guild.name}", komutlar kaydediliyor...`);
  await registerCommandsForGuild(client, guild.id);
});

registerAutoRole(client);
registerVoiceWaitingRoom(client);
registerGreeting(client);
registerInviteTracker(client);
registerIpPanel(client);
registerAntiSpam(client);
registerGeminiChat(client);
registerProfanityFilter(client);
registerVoiceTimeTracker(client);
registerRolOnayReview(client);

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    if (interaction.isChatInputCommand()) {
      if (interaction.commandName === "ping") {
        await interaction.reply("🏓 Pong! Bot çalışıyor.");
      } else if (interaction.commandName === "ticketpanel") {
        await handleTicketPanelCommand(interaction);
      } else if (interaction.commandName === "topall") {
        await handleTopAllCommand(interaction);
      } else if (interaction.commandName === "topsıfırla") {
        await handleTopResetCommand(interaction);
      } else if (interaction.commandName === "kayıt") {
        await handleKayitCommand(interaction);
      } else if (interaction.commandName === "sesaktivite") {
        await handleVoiceTimeCommand(interaction);
      } else if (interaction.commandName === "analiz") {
        await handleAnalizCommand(interaction);
      } else if (interaction.commandName === "hikayeanaliz") {
        await handleHikayeAnalizCommand(interaction);
      } else if (interaction.commandName === "kkopya") {
        await handleKkopyaCommand(interaction);
      } else if (interaction.commandName === "kanals") {
        await handleKanalsCommand(interaction);
      } else if (interaction.commandName === "sil") {
        await handleSilCommand(interaction);
      } else if (interaction.commandName === "çekiliş") {
        await handleCekilisCommand(interaction);
      } else if (interaction.commandName === "ayarla") {
        await handleAyarlaCommand(interaction);
      } else if (interaction.commandName === "ekle") {
        await handleEkleCommand(interaction);
      } else if (interaction.commandName === "kaktif") {
        await handleKaktifCommand(interaction);
      }
      // Yeni komutlar buraya "else if" olarak eklenecek.
    } else if (interaction.isStringSelectMenu()) {
      if (interaction.customId === TICKET_SELECT_ID) {
        await handleTicketCategorySelect(interaction);
      }
    } else if (interaction.isUserSelectMenu()) {
      if (interaction.customId.startsWith(TICKET_ADD_MEMBER_SELECT_PREFIX)) {
        await handleTicketAddMemberSelect(interaction);
      }
    } else if (interaction.isButton()) {
      if (interaction.customId.startsWith(TICKET_CLAIM_PREFIX)) {
        await handleTicketClaimButton(interaction);
      } else if (interaction.customId.startsWith(TICKET_ADD_MEMBER_BUTTON_PREFIX)) {
        await handleTicketAddMemberButton(interaction);
      } else if (interaction.customId.startsWith(TICKET_CLOSE_PREFIX)) {
        await handleTicketCloseButton(interaction);
      } else if (interaction.customId.startsWith(CEKILIS_JOIN_PREFIX)) {
        await handleCekilisJoinButton(interaction);
      } else if (interaction.customId.startsWith(CEKILIS_END_PREFIX)) {
        await handleCekilisEndButton(interaction);
      }
    }
  } catch (err) {
    console.error("Etkileşim hatası:", err);
    const msg = { content: "❌ Bir hata oluştu.", ephemeral: true };
    if (interaction.isRepliable()) {
      if (interaction.replied || interaction.deferred) {
        await interaction.followUp(msg).catch(() => {});
      } else {
        await interaction.reply(msg).catch(() => {});
      }
    }
  }
});

// Beklenmeyen hatalarda process'in sessizce çökmesini önle (bot "çevrimdışı" görünmesin diye).
process.on("unhandledRejection", (reason) => {
  console.error("⚠️ Yakalanmamış promise hatası:", reason);
});
process.on("uncaughtException", (err) => {
  console.error("⚠️ Yakalanmamış istisna:", err);
});

client.login(token).catch((err) => {
  console.error("❌ Bota giriş yapılamadı:", err);
  process.exit(1);
});
