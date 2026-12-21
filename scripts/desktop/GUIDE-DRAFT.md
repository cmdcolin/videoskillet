# Draft: the desktop app in docs/AI-USAGE.md

This is a draft section for `docs/AI-USAGE.md`, to land when the desktop app
ships. It is kept here because everything in `docs/` reaches the published guide
on the next deploy, and the app has no download yet. It would go first under
_Automate a running instance with Claude Code_, ahead of the `claude --chrome`
route. The recorded session is a placeholder: it is a take with `agentreel` that
uploads to the public bucket.

---

- **Claude Code, driving the desktop app.** The desktop app serves an MCP server
  from the moment it opens. **Control › Connect an AI agent…** shows the command
  for this install, which adds the app to Claude Code once:

  ```
  claude mcp add videoskillet -s user -- "/path/to/videoskillet" --mcp
  ```

  Claude Desktop, Cursor and other MCP clients take the same command as MCP
  config, which the dialog also shows. Then ask for the picture in plain words
  while the app is open. The agent gets seven tools:
  - `videoskillet_snapshot` shows it the picture, so it looks before and after
    each change and can say what it sees;
  - `videoskillet_read_board` and `videoskillet_apply_board` read and land a
    whole board, as `window.vfBoard` does;
  - `videoskillet_set_controls` and `videoskillet_list_controls` set controls by
    key and list each one's range and value;
  - `videoskillet_list_demos` lists the gallery's demos to start from;
  - `videoskillet_run_js` runs JavaScript in the app's page, for the rest of
    `window.vf`, `window.vfBoard` and `window.vfLab`.

  Nothing needs to stay in front: the desktop app keeps drawing behind other
  windows, which a browser tab does not. The server listens on a socket only
  your user account can open, so no web page or other machine reaches it, and
  `VIDEOSKILLET_DISABLE_MCP=1` turns it off.

  [recorded Claude Code session here: one prompt, the agent looking with
  snapshots and landing a board, the app in frame]

---

Changes elsewhere on the page when it lands:

- The opening paragraph names the desktop app beside the browser, as the route
  that needs no browser extension and no tab in front.
- _Keep the tab in front_ applies to the browser routes only.
- `src/ui/AgentDialog.tsx` already shows the desktop route first when
  `window.vsShell.agent` is set, so the page and the dialog say the same thing.
