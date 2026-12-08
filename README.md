# Music Player for Vicinae

Play your local music and M3U playlists from [Vicinae](https://vicinae.com). Music keeps playing in the background after you close the launcher.

![The playlist list, with a different icon style for each playlist](metadata/playlists.png)

## Requirements

- Vicinae 0.23.2 or newer on Linux
- [mpv](https://mpv.io)
- Optional: [mpv-mpris](https://github.com/hoyon/mpv-mpris), to control the music with media keys and desktop widgets

## Play a playlist from root search

Every playlist shows up in root search like an app. Type its name and press Enter to play it. The action panel can also shuffle or edit it.

![Searching for "neon 2" finds the playlist Neon2](metadata/root-search.png)

To make this work, the extension adds one app entry for each playlist to `~/.local/share/applications`. The entries are updated every five minutes, or at once when you run **Refresh Playlists**. You can hide a single playlist in its settings. **Before you uninstall the extension, turn off "Show playlists in root search" and run Refresh Playlists.** That removes the entries.

Versions of Vicinae before 0.27.5 may show a calculator result above playlists whose name looks like a calculation or unit, such as "ton 2".

## Commands

| Command | What it does |
| --- | --- |
| Playlists | Play, create, edit and delete playlists |
| Music Library | Search and play every track, or add it to a playlist |
| Now Playing | Control playback, volume and the queue |
| Play Playlist, Edit Playlist | Open a playlist by name |
| Create Playlist | Create a playlist and pick its tracks |
| Play All Music | Play the whole library |
| Play or Pause Music, Next Track, Previous Track, Stop Music | Playback controls, handy with keyboard shortcuts |
| Music Player Settings | Settings of each playlist, and the defaults |
| Playlist Icons | Pick how playlist icons look |
| Refresh Playlists | Update playlist icons and root search entries |

## Playlists

Playlists are the `.m3u` and `.m3u8` files in your music folder, so other players can use them too. Editing one keeps everything else in the file as it was. Deleted playlists go to the trash.

In a playlist, press Ctrl+N to add tracks, Ctrl+X to remove one, and Ctrl+M to move one: go to its new place and press Enter.

Each playlist can have its own shuffle, repeat and icon settings. Everything else follows the defaults in the extension's preferences.

The preferences also set the volume that music starts at. Changing it in Now Playing lasts until the music stops.

## Playlist icons

Icons are made from the cover art of the tracks. Pick a style for all playlists with the **Playlist Icons** command or in **Music Player Settings**, or for one playlist in its settings:

- **Cover Mosaic:** the first four covers
- **First Cover**
- **Stacked Covers**
- **Vinyl Record:** a record with the first cover as its label
- **Playlist Icon on Cover Colors**
- **Equalizer in Cover Colors**
- **Initials on Cover Colors**
- **Symbol:** one of 29 symbols, in a color of your choice
- **Custom Image:** your own file, for a single playlist

## Development

```sh
npm install
npm run dev     # build, install in Vicinae and reload on changes
npm test
npm run lint
npm run typecheck
```

## Credits

The symbols are from [Lucide](https://lucide.dev) (ISC License, see `src/lib/symbols.ts`).
