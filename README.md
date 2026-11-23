# Discord registration bot

The bot helps new members register in one Discord server. It uses the game username as the server nickname and gives the member the Member role.

## Set up Discord

1. Create a Discord app. Enable **Guild Install** and add the `bot` and `applications.commands` scopes. [Discord app setup](https://docs.discord.com/developers/tutorials/developing-a-user-installable-app#configuring-default-install-settings)
2. Select **View Channels**, **Send Messages**, **Manage Nicknames**, and **Manage Roles**. Install the bot in the server.
3. Choose or create a role to use as the **Member** role. You can use any name for this role. Move the bot's highest role above it in the role list.
4. Set channel access so new members can see Welcome and Rules. Give the Member role access to the other channels.
5. Make sure the bot can view Welcome and send messages in it.
6. Turn on **Developer Mode** in Discord settings. Copy the server ID, Welcome channel ID, and Member role ID.

## Run the bot on Windows

Use Node.js 24.17 or later. Create the local settings file in PowerShell.

```powershell
Copy-Item .env.example .env
```

Enter the bot token and the three IDs in `.env`. Keep the bot token private.

```powershell
npm ci
npm run build
npm start
```

After the bot starts, run `/setup` as a server administrator from any channel in the server. The bot posts the **Register** button in the channel set by `DISCORD_WELCOME_CHANNEL_ID`. The same button works after you restart the bot.

If Discord cannot open the configured server, check `DISCORD_SERVER_ID` against the ID that Discord shows for that server. Check that the bot for `DISCORD_TOKEN` appears in the server's member list. If the bot is missing, install the app with **Add to server**.

## Check registration

1. Join the server with a separate account that has no roles. Check that the account can see Welcome and Rules.
2. Select **Register** in Welcome. Enter a game username in the Discord form.
3. Check the private reply. Check that the server nickname shows the game username and that the account has the Member role.
4. Use the button again. Check that the bot reports that the account has already registered.
5. Leave the server with the test account. Rejoin and check that the account can register again.

Run `npm test` to check the registration logic without a Discord connection.
