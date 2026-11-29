import {
  ChannelType,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
} from "discord.js";

const layout: readonly {
  name: string;
  channels: readonly (readonly [emoji: string, name: string])[];
  private?: boolean;
}[] = [
  { name: "Kayıtsız Oyuncular", channels: [["👋", "hoş-geldin"], ["📋", "kayıt-bilgi"], ["🛟", "kayıt-yardım"]] },
  { name: "Whitelist Oyuncular", channels: [["💬", "oyuncu-sohbet"], ["🎮", "oyun-bilgileri"], ["🛠️", "oyuncu-destek"]] },
  { name: "Başvurular", channels: [["📌", "başvuru-rehberi"], ["🪪", "whitelist-başvuruları"], ["🛡️", "yetkili-başvuruları"], ["📬", "başvuru-sonuçları"]] },
  { name: "Corellia • Tarafsız Bölge", channels: [["🪐", "corellia-bilgi"], ["🚀", "corellia-rol"], ["💱", "corellia-ticaret"]] },
  { name: "Coruscant • İmparatorluk Gezegeni", channels: [["🏙️", "coruscant-bilgi"], ["🛰️", "coruscant-rol"], ["⚔️", "imparatorluk-emirleri"]] },
  { name: "Ilum • Kaynak Gezegeni", channels: [["❄️", "ilum-bilgi"], ["🌌", "ilum-rol"], ["💎", "ilum-kaynak-seferleri"]] },
  { name: "Dantooine • Direniş Karargâhı", channels: [["🌾", "dantooine-bilgi"], ["🚀", "dantooine-rol"], ["🎯", "direniş-görevleri"]] },
  { name: "Mustafar • Kaynak Gezegeni", channels: [["🌋", "mustafar-bilgi"], ["🚀", "mustafar-rol"], ["⛏️", "mustafar-kaynak-seferleri"]] },
  { name: "Kashyyyk • Kaynak Gezegeni", channels: [["🌿", "kashyyyk-bilgi"], ["🚀", "kashyyyk-rol"], ["🪵", "kashyyyk-kaynak-seferleri"]] },
  { name: "Duyuru ve Kurallar", channels: [["📢", "duyurular"], ["📜", "sunucu-kuralları"], ["⚖️", "rol-kuralları"], ["🆕", "güncellemeler"]] },
  { name: "Yetkili ve Yönetim", channels: [["🛡️", "yetkili-sohbet"], ["🗒️", "yönetim-notları"], ["📌", "yetkili-görevleri"]], private: true },
  { name: "Karakter Gelişimi ve Hikâye", channels: [["👤", "karakter-tanıtımları"], ["📈", "karakter-gelişimi"], ["📖", "karakter-hikâyeleri"], ["📝", "rol-günlükleri"]] },
  { name: "Log Odaları", channels: [["🪪", "kayıt-log"], ["🛡️", "moderasyon-log"], ["💬", "mesaj-log"], ["🚪", "giriş-çıkış-log"]], private: true },
];

export const ekleCommand = new SlashCommandBuilder()
  .setName("ekle")
  .setDescription("Star Wars RP kanallarını kurar ve mevcut adlarına emoji ekler")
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
    let channelsRenamed = 0;
    const failed: string[] = [];
    const reason = "Star Wars RP kanal kurulumu: /ekle";

    for (const section of layout) {
      let category = existing.find((channel) => channel?.type === ChannelType.GuildCategory && (channel.name === section.name || channel.name === section.name.split(" • ", 1)[0]));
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
      const textChannels = existing.filter((channel) =>
        channel?.type === ChannelType.GuildText && channel.parentId === categoryId
      );
      for (const [emoji, name] of section.channels) {
        const decoratedName = `${emoji}│${name}`;
        if (textChannels.some((channel) => channel?.name === decoratedName)) continue;

        const originalChannel = textChannels.find((channel) => channel?.name === name);
        try {
          if (originalChannel) {
            await originalChannel.setName(decoratedName, reason);
            channelsRenamed++;
          } else {
            await guild.channels.create({ name: decoratedName, type: ChannelType.GuildText, parent: categoryId, reason });
            channelsCreated++;
          }
        } catch (error) {
          console.error("[/ekle] Kanal güncellenemedi:", section.name, name, error);
          failed.push("#" + name);
        }
      }
    }

    const summary = categoriesCreated || channelsCreated || channelsRenamed
      ? `${categoriesCreated} kategori ve ${channelsCreated} kanal oluşturuldu. ${channelsRenamed} kanala emoji eklendi.`
      : "Kanal düzeni güncel. Değişiklik yapılmadı.";
    const failureNote = failed.length ? "\nTamamlanamadı: " + failed.join(", ") : "";
    await interaction.editReply(summary + failureNote);
  } finally {
    guildsInProgress.delete(guild.id);
  }
}
