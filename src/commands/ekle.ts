import {
  ChannelType,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
} from "discord.js";

const layout = [
  { name: "Kayıtsız Oyuncular", channels: ["hoş-geldin", "kayıt-bilgi", "kayıt-yardım"] },
  { name: "Whitelist Oyuncular", channels: ["oyuncu-sohbet", "oyun-bilgileri", "oyuncu-destek"] },
  { name: "Başvurular", channels: ["başvuru-rehberi", "whitelist-başvuruları", "yetkili-başvuruları", "başvuru-sonuçları"] },
  { name: "Corellia • Tarafsız Bölge", channels: ["corellia-bilgi", "corellia-rol", "corellia-ticaret"] },
  { name: "Coruscant • İmparatorluk Gezegeni", channels: ["coruscant-bilgi", "coruscant-rol", "imparatorluk-emirleri"] },
  { name: "Ilum • Kaynak Gezegeni", channels: ["ilum-bilgi", "ilum-rol", "ilum-kaynak-seferleri"] },
  { name: "Dantooine • Direniş Karargâhı", channels: ["dantooine-bilgi", "dantooine-rol", "direniş-görevleri"] },
  { name: "Mustafar • Kaynak Gezegeni", channels: ["mustafar-bilgi", "mustafar-rol", "mustafar-kaynak-seferleri"] },
  { name: "Kashyyyk • Kaynak Gezegeni", channels: ["kashyyyk-bilgi", "kashyyyk-rol", "kashyyyk-kaynak-seferleri"] },
  { name: "Duyuru ve Kurallar", channels: ["duyurular", "sunucu-kuralları", "rol-kuralları", "güncellemeler"] },
  { name: "Yetkili ve Yönetim", channels: ["yetkili-sohbet", "yönetim-notları", "yetkili-görevleri"], private: true },
  { name: "Karakter Gelişimi ve Hikâye", channels: ["karakter-tanıtımları", "karakter-gelişimi", "karakter-hikâyeleri", "rol-günlükleri"] },
  { name: "Log Odaları", channels: ["kayıt-log", "moderasyon-log", "mesaj-log", "giriş-çıkış-log"], private: true },
];

export const ekleCommand = new SlashCommandBuilder()
  .setName("ekle")
  .setDescription("Star Wars RP kategorilerini ve metin kanallarını oluşturur")
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels);

const guildsInProgress = new Set<string>();

export async function handleEkleCommand(interaction: ChatInputCommandInteraction): Promise<void> {
  const { guild } = interaction;
  if (!guild || !interaction.memberPermissions?.has(PermissionFlagsBits.ManageChannels)) {
    await interaction.reply({ content: "Bu komut için Kanalları Yönet yetkisi gerekiyor.", flags: MessageFlags.Ephemeral });
    return;
  }

  if (guildsInProgress.has(guild.id)) {
    await interaction.reply({ content: "Bu sunucuda kanal kurulumu zaten devam ediyor.", flags: MessageFlags.Ephemeral });
    return;
  }

  guildsInProgress.add(guild.id);
  try {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const botMember = guild.members.me ?? await guild.members.fetchMe();
    if (!botMember.permissions.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ManageChannels])) {
      await interaction.editReply("Bot rolüne Kanalları Görüntüle ve Kanalları Yönet izinlerini verip tekrar dene.");
      return;
    }

    const existing = await guild.channels.fetch();
    let categoriesCreated = 0;
    let channelsCreated = 0;
    const failed: string[] = [];
    const reason = "Star Wars RP kanal kurulumu: /ekle";

    for (const section of layout) {
      let category = existing.find((channel) => channel?.type === ChannelType.GuildCategory && channel.name === section.name);
      if (!category) {
        try {
          category = await guild.channels.create({
            name: section.name,
            type: ChannelType.GuildCategory,
            reason,
            permissionOverwrites: section.private ? [
              { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
              { id: botMember.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ManageChannels] },
            ] : undefined,
          });
          categoriesCreated++;
        } catch (error) {
          console.error("[/ekle] Kategori oluşturulamadı:", section.name, error);
          failed.push(section.name);
          continue;
        }
      }

      const categoryId = category.id;
      for (const name of section.channels) {
        const exists = existing.some((channel) =>
          channel?.type === ChannelType.GuildText && channel.parentId === categoryId && channel.name === name
        );
        if (exists) continue;

        try {
          await guild.channels.create({ name, type: ChannelType.GuildText, parent: categoryId, reason });
          channelsCreated++;
        } catch (error) {
          console.error("[/ekle] Kanal oluşturulamadı:", section.name, name, error);
          failed.push("#" + name);
        }
      }
    }

    const summary = categoriesCreated || channelsCreated
      ? categoriesCreated + " kategori ve " + channelsCreated + " metin kanalı oluşturuldu."
      : "Yeni kategori veya kanal oluşturulmadı.";
    const failureNote = failed.length ? "\nOluşturulamadı: " + failed.join(", ") : "";
    await interaction.editReply(summary + failureNote);
  } finally {
    guildsInProgress.delete(guild.id);
  }
}
