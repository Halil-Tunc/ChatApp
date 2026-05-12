# Chat App V2

Chat App V2 is a real-time online chat application built with a browser front end and a Node.js WebSocket server. The app allows users to join rooms, send messages instantly, start direct messages, react to messages, reply to messages, and customize their chat experience.

## Features

- Real-time messaging
- Chat rooms
- Direct messages
- Online user list
- Typing indicators
- Message replies
- Emoji reactions
- Message timestamps
- Copy message button
- Saved customization settings
- Light, dark, and midnight themes
- Custom accent color
- Status message
- Font size options
- Message density options
- Sound notification toggle
- Responsive layout for different screen sizes

## Technologies Used

- HTML
- CSS
- JavaScript
- Node.js
- Express
- WebSocket library `ws`
- Browser `localStorage`

## Project Structure

```text
chat-app/
  package.json
  server.js
  public/
    index.html
    style.css
    app.js
  README.md
```

## How the App Works

This project uses a client-server architecture.

The browser acts as the client. When a user opens the app, they enter a display name, status message, room name, and accent color. The browser then connects to the server through a WebSocket connection.

The Node.js server handles all active connections. It keeps track of online users, chat rooms, direct messages, typing indicators, message history, and reactions.

When a user sends a message, the message is sent to the server. The server then sends that message to the correct users. For room messages, the server sends the message to everyone in the same room. For direct messages, the server sends the message only to the two users in that private conversation.

## WebSockets and Networking

This app uses WebSockets for real-time communication.

WebSockets allow the client and server to keep a connection open, so both sides can send data at any time. This is different from a normal HTTP request, where the browser asks for information and the server responds once.

WebSockets still use TCP underneath, which means the communication is reliable and ordered. This connects to the main networking ideas of the project, including:

- Client-server architecture
- TCP communication
- Ports
- IP addresses
- Routing
- Real-time message transfer

## Requirements

Before running this project, make sure you have:

- Node.js installed
- npm installed

You can check by running:

```bash
node -v
npm -v
```

If both commands show version numbers, you are ready to run the project.

## How to Run the Project

First, open the terminal and go into the project folder:

```bash
cd chat-app
```

Install the project dependencies:

```bash
npm install
```

Start the server:

```bash
npm run dev
```

If everything works, you should see something like:

```text
Chat App V2 running on http://localhost:3000
```

Open the app in your browser at:

```text
http://localhost:3000
```

## How to Run the Project in CodeSandbox

If you are using CodeSandbox, make sure you are in a Node.js environment.

In the terminal, go into the project folder:

```bash
cd chat-app
```

Install dependencies:

```bash
npm install
```

Run the server:

```bash
npm run dev
```

Then open the preview for port `3000`.

## How to Test the Project

To test the chat app, open the app in two different browser tabs or windows.

In the first tab, join as:

```text
Display name: Alice
Room: general
```

In the second tab, join as:

```text
Display name: Bob
Room: general
```

Then test these features:

1. Send a message from Alice to Bob.
2. Send a message from Bob to Alice.
3. Check that both users appear in the online users list.
4. Click a user from the online users list to start a direct message.
5. Reply to a message.
6. React to a message using emojis.
7. Change the theme in settings.
8. Change the accent color in settings.
9. Join a different room.
10. Leave the chat and make sure the user list updates.

## Available Rooms

The app starts with these default rooms:

```text
general
study
random
project
```

Users can also create or join another room by typing a room name in the room input box.

## Customization Options

Users can customize:

- Display name
- Status message
- Theme
- Accent color
- Message density
- Font size
- Sound notifications
- System message visibility

These settings are saved in the browser using `localStorage`, so the app remembers the user's preferences after refreshing the page.

## Important Notes

This version is designed for learning and demonstration purposes.

The app currently stores message history only while the server is running. If the server restarts, the message history is cleared.

The app does not currently include:

- Permanent database storage
- Account passwords
- User authentication
- Encrypted private messages
- File sharing
- Image uploads

## Future Improvements

Possible future improvements include:

- Saved message history with a database
- User accounts and passwords
- Profile pictures
- Friend requests
- Message search
- Pinned messages
- Notifications
- Image and file sharing
- Admin controls
- Deployment to a public hosting platform

## Common Errors

### `npm: command not found`

This means Node.js and npm are not installed or not available in the current environment.

In CodeSandbox, make sure the project is using a Node.js environment.

### Port already in use

If port `3000` is already being used, stop the other running server or restart the environment.

### Page does not load

Make sure the server is running with:

```bash
npm run dev
```

Then open:

```text
http://localhost:3000
```

### Messages are not sending

Check that:

- Both users are connected
- Both users are in the correct room
- The server is still running
- The browser console does not show WebSocket errors

## Author

Created as a real-time chat application project using WebSockets, client-server architecture, and network programming fundamentals.
