import {
  ChannelType,
  Client,
  DiscordAPIError,
  Events,
  GatewayIntentBits,
  PermissionFlagsBits,
  RESTJSONErrorCodes,
} from 'discord.js';
import { createRegistrationHandler, logError, setupCommand } from './registration.js';

function readDiscordId(name: string): string {
  const id = process.env[name]?.trim();
  if (!id || !/^[1-9]\d{0,19}$/.test(id)) {
    throw new Error(`Set ${name} to a Discord ID in .env.`);
  }
  return id;
}

async function start(): Promise<void> {
  const token = process.env.DISCORD_TOKEN?.trim();
  if (!token) throw new Error('Set DISCORD_TOKEN in .env.');

  const config = {
    serverId: readDiscordId('DISCORD_SERVER_ID'),
    welcomeChannelId: readDiscordId('DISCORD_WELCOME_CHANNEL_ID'),
    memberRoleId: readDiscordId('DISCORD_MEMBER_ROLE_ID'),
  };
  const client = new Client({ intents: [GatewayIntentBits.Guilds] });

  client.on(Events.Error, logError);
  client.once(Events.ClientReady, async (readyClient) => {
    try {
      const guild = await readyClient.guilds.fetch(config.serverId).catch((error: unknown) => {
        if (error instanceof DiscordAPIError && (
          error.code === RESTJSONErrorCodes.UnknownGuild || error.code === RESTJSONErrorCodes.MissingAccess
        )) {
          throw new Error(
            'Discord could not open the configured server. Check DISCORD_SERVER_ID in .env. ' +
            'Install the bot that uses DISCORD_TOKEN in that server.',
            { cause: error },
          );
        }
        throw error;
      });
      const [welcome, memberRole, bot] = await Promise.all([
        guild.channels.fetch(config.welcomeChannelId),
        guild.roles.fetch(config.memberRoleId),
        guild.members.fetchMe(),
      ]);

      if (welcome?.type !== ChannelType.GuildText) {
        throw new Error('Set DISCORD_WELCOME_CHANNEL_ID to the Welcome text channel.');
      }
      if (!memberRole || memberRole.name !== 'Member' || memberRole.managed) {
        throw new Error('Set DISCORD_MEMBER_ROLE_ID to the Member role that the administrator created.');
      }
      if (!bot.permissions.has(PermissionFlagsBits.ManageNicknames)) {
        throw new Error('Give the bot role the Manage Nicknames permission in Discord.');
      }
      if (!bot.permissions.has(PermissionFlagsBits.ManageRoles)) {
        throw new Error('Give the bot role the Manage Roles permission in Discord.');
      }
      if (bot.roles.highest.comparePositionTo(memberRole) <= 0) {
        throw new Error('Move the bot role above the Member role in Discord.');
      }
      if (!welcome.permissionsFor(bot).has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages])) {
        throw new Error('Let the bot view Welcome and send messages in it.');
      }

      const handleInteraction = createRegistrationHandler(config);
      client.on(Events.InteractionCreate, (interaction) => {
        void handleInteraction(interaction).catch(logError);
      });
      await guild.commands.create(setupCommand.toJSON());
      console.log('The bot is ready. An administrator can run /setup in Welcome.');
    } catch (error) {
      logError(error);
      await client.destroy();
      process.exitCode = 1;
    }
  });

  await client.login(token);
}

void start().catch((error: unknown) => {
  logError(error);
  process.exitCode = 1;
});
