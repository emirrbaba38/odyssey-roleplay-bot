import {
  ChannelType, MessageFlags, PermissionFlagsBits, SlashCommandBuilder,
  type ChatInputCommandInteraction,
} from "discord.js";
import { STAR_WARS_GUILD_NAME } from "../events/auto-role.js";

const categoriesToRemove = new Set([
  "sihir bakanligi", "sihir bakanligi odalari", "hogsmeade", "hogsmeade odalari",
  "karanlik taraf", "karanlik taraf odalari", "seherbaz odalari", "profesor odalari",
  "rol sahibi odalari", "ortak olusum alani", "haftanin olusum sahipleri",
  "hufflepuff", "ravenclaw", "obliviate", "imperius", "rolsel bilgilendirmeler",
]);
const housesToEmpty = new Set(["slytherin", "slytharin", "gryffindor"]);
const running = new Set<string>();

function normalize(name: string): string {
  return name.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/ı/g, "i").replace(/[^a-z0-9]+/g, " ").trim();
}

export const kanalsCommand = new SlashCommandBuilder()
  .setName("kanals")
  .setDescription("Belirlenen eski Hogwarts kanallarını ve kategorilerini kalıcı olarak siler")
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator);

export async function handleKanalsCommand(interaction: ChatInputCommandInteraction): Promise<void> {
  const { guild } = interaction;
  if (!guild || guild.name !== STAR_WARS_GUILD_NAME ||
      !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    await interaction.reply({ content: "Bu komutu Odyssey Star Wars yöneticileri kullanabilir.", flags: MessageFlags.Ephemeral });
    return;
  }
  if (running.has(guild.id)) {
    await interaction.reply({ content: "Kanal temizliği zaten devam ediyor.", flags: MessageFlags.Ephemeral });
    return;
  }

  running.add(guild.id);
  try {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const channels = await guild.channels.fetch();
    const categories = channels.filter((channel) => channel?.type === ChannelType.GuildCategory &&
      categoriesToRemove.has(normalize(channel.name)));
    const houseCategories = channels.filter((channel) => channel?.type === ChannelType.GuildCategory &&
      housesToEmpty.has(normalize(channel.name)));
    const rooms = channels.filter((channel) => {
      if (!channel || channel.type === ChannelType.GuildCategory) return false;
      if (channel.parentId && (categories.has(channel.parentId) || houseCategories.has(channel.parentId))) return true;
      const name = normalize(channel.name);
      if (channel.type === ChannelType.GuildVoice && name === "hogsmeade") return true;
      return channel.parentId !== null &&
        normalize(channels.get(channel.parentId)?.name ?? "") === "istek oneri" &&
        (name === "whitelist buyu istek" || name === "whitelist buyu istegi");
    });
    if (interaction.channelId && rooms.has(interaction.channelId)) {
      await interaction.editReply("Komutu silinecek odalardan birinde çalıştırdın. Başka bir kanalda /kanals yaz.");
      return;
    }
    const blocked = [...rooms.values(), ...categories.values()].filter((channel) => channel && !channel.deletable);
    if (blocked.length) {
      const names = blocked.map((channel) => channel?.name).join(", ").slice(0, 1500);
      await interaction.editReply("Bot bu kanalları silemiyor. Kanalları Yönet iznini kontrol et: " + names);
      return;
    }

    let removedRooms = 0;
    let removedCategories = 0;
    const failures: string[] = [];
    const reason = "Odyssey Star Wars: /kanals Hogwarts şablonu temizliği";
    for (const room of rooms.values()) {
      if (!room) continue;
      try {
        await room.delete(reason);
        removedRooms++;
      } catch (error) {
        failures.push(room.name);
        console.error("[/kanals] Kanal silinemedi:", room.id, error);
      }
    }
    const remaining = await guild.channels.fetch();
    for (const category of categories.values()) {
      if (!category || !remaining.has(category.id)) continue;
      if (remaining.some((channel) => channel?.parentId === category.id)) {
        failures.push(category.name);
        continue;
      }
      try {
        await category.delete(reason);
        removedCategories++;
      } catch (error) {
        failures.push(category.name);
        console.error("[/kanals] Kategori silinemedi:", category.id, error);
      }
    }
    const details = failures.length ? "\nTamamlanamadı: " + failures.join(", ").slice(0, 1500) : "";
    await interaction.editReply(removedRooms + " kanal ve " + removedCategories + " kategori silindi." + details);
  } finally {
    running.delete(guild.id);
  }
}
