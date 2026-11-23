import assert from 'node:assert/strict';
import test from 'node:test';
import { ChannelType, DiscordAPIError, MessageFlags, RESTJSONErrorCodes } from 'discord.js';
import { createRegistrationHandler } from '../dist/registration.js';

const config = { serverId: 'server', welcomeChannelId: 'welcome', memberRoleId: 'member' };

function formSubmission({ memberId = 'new-member', roleIds = new Set(), manageable = true, setNickname, addRole } = {}) {
  const events = [];
  const interaction = {
    guildId: config.serverId,
    channelId: config.welcomeChannelId,
    customId: 'registration:submit',
    user: { id: memberId },
    fields: { getTextInputValue: () => '  GameName  ' },
    guild: {
      members: {
        fetch: async () => ({
          manageable,
          setNickname: setNickname ?? (async (name) => events.push(['nickname', name])),
          roles: {
            cache: roleIds,
            add: addRole ?? (async (id) => {
              roleIds.add(id);
              events.push(['role', id]);
            }),
          },
        }),
      },
    },
    inCachedGuild: () => true,
    isChatInputCommand: () => false,
    isButton: () => false,
    isModalSubmit: () => true,
    reply: async (response) => events.push(['reply', response.content, response.flags]),
    deferReply: async (response) => events.push(['defer', response.flags]),
    editReply: async (message) => events.push(['reply', message]),
  };

  return { interaction, events };
}

test('Registration sets the server nickname before it gives the Member role', async () => {
  const { interaction, events } = formSubmission();
  await createRegistrationHandler(config)(interaction);

  assert.deepEqual(events, [
    ['defer', MessageFlags.Ephemeral],
    ['nickname', 'GameName'],
    ['role', config.memberRoleId],
    ['reply', 'Registration is complete.'],
  ]);
});

test('A rejected server nickname leaves the Member role unset and permits a retry', async (context) => {
  context.mock.method(console, 'error', () => {});
  const handleInteraction = createRegistrationHandler(config);
  const badForm = formSubmission({
    setNickname: async () => {
      throw new DiscordAPIError(
        { message: 'Invalid Form Body', code: RESTJSONErrorCodes.InvalidFormBodyOrContentType },
        RESTJSONErrorCodes.InvalidFormBodyOrContentType, 400, 'PATCH', '/', {},
      );
    },
  });
  await handleInteraction(badForm.interaction);
  assert.deepEqual(badForm.events, [
    ['defer', MessageFlags.Ephemeral],
    ['reply', 'Discord rejected the server nickname. Check your game username and try again.'],
  ]);

  const retry = formSubmission();
  await handleInteraction(retry.interaction);
  assert.deepEqual(retry.events[2], ['role', config.memberRoleId]);
});

test('The bot permits a retry after a role assignment fails', async (context) => {
  context.mock.method(console, 'error', () => {});
  const handleInteraction = createRegistrationHandler(config);
  const first = formSubmission({ addRole: async () => { throw new Error('Role assignment failed.'); } });
  await handleInteraction(first.interaction);
  assert.deepEqual(first.events, [
    ['defer', MessageFlags.Ephemeral],
    ['nickname', 'GameName'],
    ['reply', 'I could not complete registration. Try again or ask a server administrator for help.'],
  ]);

  const retry = formSubmission();
  await handleInteraction(retry.interaction);
  assert.deepEqual(retry.events[2], ['role', config.memberRoleId]);
});

test('The bot explains when Discord blocks it from changing a server nickname', async () => {
  const { interaction, events } = formSubmission({ manageable: false });
  await createRegistrationHandler(config)(interaction);

  assert.deepEqual(events, [
    ['defer', MessageFlags.Ephemeral],
    ['reply', 'Discord does not let me change your server nickname. Ask a server administrator for help.'],
  ]);
});

test('Repeated submissions leave a registered member’s server nickname unchanged', async () => {
  const handleInteraction = createRegistrationHandler(config);
  const roleIds = new Set();
  const first = formSubmission({ roleIds });
  const second = formSubmission({ roleIds });

  await Promise.all([handleInteraction(first.interaction), handleInteraction(second.interaction)]);
  assert.deepEqual(second.events, [['reply', 'Your registration is in progress.', MessageFlags.Ephemeral]]);

  const later = formSubmission({ roleIds });
  await handleInteraction(later.interaction);
  assert.deepEqual(later.events, [
    ['defer', MessageFlags.Ephemeral],
    ['reply', 'You have already registered.'],
  ]);
});

test('Two members can use the same game username', async () => {
  const handleInteraction = createRegistrationHandler(config);
  const first = formSubmission({ memberId: 'first-member' });
  const second = formSubmission({ memberId: 'second-member' });

  await Promise.all([handleInteraction(first.interaction), handleInteraction(second.interaction)]);
  assert.deepEqual(first.events, second.events);
  assert.deepEqual(second.events[2], ['role', config.memberRoleId]);
});

test('A member can register again after they rejoin without the Member role', async () => {
  const handleInteraction = createRegistrationHandler(config);
  const first = formSubmission();
  await handleInteraction(first.interaction);

  const afterRejoin = formSubmission();
  await handleInteraction(afterRejoin.interaction);
  assert.deepEqual(first.events, afterRejoin.events);
  assert.deepEqual(afterRejoin.events[2], ['role', config.memberRoleId]);
});

test('Only an administrator can post the button in Welcome from another channel', async () => {
  const handleInteraction = createRegistrationHandler(config);
  const { interaction, events } = formSubmission();
  const sentMessages = [];
  const welcome = {
    id: config.welcomeChannelId,
    type: ChannelType.GuildText,
    send: async (message) => sentMessages.push(message),
  };
  const command = {
    ...interaction,
    id: 'setup-id',
    channelId: 'admin-channel',
    channel: { id: 'admin-channel', type: ChannelType.GuildText, send: async () => assert.fail() },
    guild: {
      channels: {
        fetch: async (id) => {
          assert.equal(id, config.welcomeChannelId);
          return welcome;
        },
      },
    },
    commandName: 'setup',
    isChatInputCommand: () => true,
    memberPermissions: { has: () => false },
  };

  await handleInteraction(command);
  assert.deepEqual(events, [['reply', 'Only a server administrator can use this command.', MessageFlags.Ephemeral]]);
  assert.equal(sentMessages.length, 0);

  command.memberPermissions = { has: () => true };
  await handleInteraction(command);
  assert.equal(sentMessages.length, 1);
  assert.equal(sentMessages[0].components[0].toJSON().components[0].custom_id, 'registration:open');
  assert.deepEqual(events.slice(1), [
    ['defer', MessageFlags.Ephemeral],
    ['reply', 'I posted the registration button in Welcome.'],
  ]);
});

test('The button opens a form with one field for the game username', async () => {
  const { interaction } = formSubmission();
  const forms = [];
  await createRegistrationHandler(config)({
    ...interaction,
    customId: 'registration:open',
    isButton: () => true,
    isModalSubmit: () => false,
    member: { roles: { cache: new Set() } },
    showModal: async (form) => forms.push(form.toJSON()),
  });

  assert.equal(forms[0].custom_id, 'registration:submit');
  assert.equal(forms[0].components.length, 1);
  assert.equal(forms[0].components[0].component.custom_id, 'game-username');
  assert.equal(forms[0].components[0].component.max_length, 32);
});
