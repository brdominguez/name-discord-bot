import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  DiscordAPIError,
  LabelBuilder,
  MessageFlags,
  ModalBuilder,
  PermissionFlagsBits,
  RESTJSONErrorCodes,
  SlashCommandBuilder,
  TextInputBuilder,
  TextInputStyle,
  type Interaction,
} from 'discord.js';

const registrationButtonId = 'registration:open';
const registrationFormId = 'registration:submit';
const gameUsernameFieldId = 'game-username';
const alreadyRegistered = 'You already have the Member role.';

export const setupCommand = new SlashCommandBuilder()
  .setName('setup')
  .setDescription('Post the registration button in Welcome.')
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator);

export interface RegistrationConfig {
  serverId: string;
  welcomeChannelId: string;
  memberRoleId: string;
}

export function logError(error: unknown): void {
  if (error instanceof DiscordAPIError) {
    console.error(`Discord returned error ${error.code} (HTTP ${error.status}).`);
    return;
  }

  console.error(error instanceof Error ? error.message : 'An unexpected error occurred.');
}

export function createRegistrationHandler(config: RegistrationConfig) {
  const registrationsInProgress = new Set<string>();

  return async function handleInteraction(interaction: Interaction): Promise<void> {
    if (interaction.guildId !== config.serverId || !interaction.inCachedGuild()) return;

    if (interaction.isChatInputCommand() && interaction.commandName === setupCommand.name) {
      const channel = interaction.channel;
      if (!interaction.memberPermissions.has(PermissionFlagsBits.Administrator)) {
        await interaction.reply({
          content: 'Only a server administrator can use this command.',
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      if (channel?.id !== config.welcomeChannelId || channel.type !== ChannelType.GuildText) {
        await interaction.reply({ content: 'Use this command in Welcome.', flags: MessageFlags.Ephemeral });
        return;
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      try {
        const button = new ButtonBuilder()
          .setCustomId(registrationButtonId)
          .setLabel('Register')
          .setStyle(ButtonStyle.Primary);
        await channel.send({
          content: 'Select **Register** and enter the username you use in the game.',
          components: [new ActionRowBuilder<ButtonBuilder>().addComponents(button)],
          nonce: interaction.id,
          enforceNonce: true,
        });
      } catch (error) {
        logError(error);
        await interaction.editReply('I could not post the registration button. Check my permissions in Welcome.');
        return;
      }

      await interaction.editReply('I posted the registration button in Welcome.');
      return;
    }

    if (interaction.channelId !== config.welcomeChannelId) return;

    if (interaction.isButton() && interaction.customId === registrationButtonId) {
      if (interaction.member.roles.cache.has(config.memberRoleId)) {
        await interaction.reply({ content: alreadyRegistered, flags: MessageFlags.Ephemeral });
        return;
      }

      const field = new TextInputBuilder()
        .setCustomId(gameUsernameFieldId)
        .setStyle(TextInputStyle.Short)
        .setRequired(true)
        .setMinLength(1)
        .setMaxLength(32);
      const form = new ModalBuilder()
        .setCustomId(registrationFormId)
        .setTitle('Register')
        .addLabelComponents(new LabelBuilder().setLabel('Game username').setTextInputComponent(field));

      await interaction.showModal(form);
      return;
    }

    if (!interaction.isModalSubmit() || interaction.customId !== registrationFormId) return;

    const memberId = interaction.user.id;
    if (registrationsInProgress.has(memberId)) {
      await interaction.reply({
        content: 'Your registration is in progress.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    registrationsInProgress.add(memberId);
    try {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      let reply = 'Registration is complete. You now have the Member role.';
      try {
        const gameUsername = interaction.fields.getTextInputValue(gameUsernameFieldId).trim();
        const member = await interaction.guild.members.fetch({ user: memberId, force: true });

        if (member.roles.cache.has(config.memberRoleId)) {
          reply = alreadyRegistered;
        } else if (member.pending) {
          reply = 'Accept the server rules in Discord before you register.';
        } else if (!member.manageable) {
          reply = 'Discord does not let me change your server nickname. Ask a server administrator for help.';
        } else if (!gameUsername) {
          reply = 'Enter your game username and try again.';
        } else {
          await member.setNickname(gameUsername, 'Member registration');
          await member.roles.add(config.memberRoleId, 'Member registration');
        }
      } catch (error) {
        logError(error);
        reply = error instanceof DiscordAPIError && error.code === RESTJSONErrorCodes.InvalidFormBodyOrContentType
          ? 'Discord rejected the server nickname. Check your game username and try again.'
          : 'I could not complete registration. Try again or ask a server administrator for help.';
      }

      await interaction.editReply(reply);
    } finally {
      registrationsInProgress.delete(memberId);
    }
  };
}
