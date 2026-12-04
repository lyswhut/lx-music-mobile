# lx-music-mobile fork

## Android TV and WebDAV

Open **Settings → Basic → WebDAV Music Library**. Enter the complete WebDAV endpoint (for example `https://nas.example/dav`), username, and password, then choose **Connect and read library**. The client creates `/Music/library`, `/Music/cache`, and `/Music/metadata` beneath that endpoint. Browse directories with the remote's D-pad and select an audio file to stream it directly.

This client uses WebDAV `PROPFIND`, `MKCOL`, and `PUT`, and supports HTTP Basic authentication. The directory listing index is stored remotely at `/Music/cache/library-index.json`; it is not written to the device. Music files are streamed from the server and are not downloaded by this screen. The native audio player may still use transient in-memory/network buffers, and its own internal buffering is controlled by the underlying player implementation.

The WebDAV URL, username, and password are stored in the app's local settings storage, as requested. Use HTTPS when possible. This is an Android TV-oriented starting implementation; authentication schemes other than Basic and providers that reject direct authenticated streaming are not supported.
