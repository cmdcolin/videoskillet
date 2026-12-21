// Where the running app and the MCP server meet: a socket in a directory only
// the current user can open, or on Windows a named pipe.
//
// The path is computed from node alone, because the MCP server runs before
// Electron is ready (or as plain node) and an MCP client strips most of the
// environment from it. Both ends build the same list of directories:
//
// - on Linux, logind's per-user runtime directory /run/user/<uid>, named from
//   the uid rather than $XDG_RUNTIME_DIR, which a client strips;
// - on macOS, ~/Library/Caches, named from $HOME, which a client keeps;
// - otherwise a per-user directory under the temp folder.
//
// Each end refuses a directory that is not a real directory owned by this user
// with no access for anyone else, so another account on the machine can neither
// serve nor connect. The socket grants nothing a process running as this user
// does not already have.

const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const NAME = 'videoskillet-mcp'

const user = () => os.userInfo().username.replaceAll(/[^\w.-]+/g, '_')

const candidates = () => {
  if (process.platform === 'win32') return []
  const list = []
  if (process.platform === 'linux') {
    list.push(path.join(`/run/user/${process.getuid()}`, NAME))
  }
  if (process.platform === 'darwin') {
    list.push(path.join(os.homedir(), 'Library', 'Caches', NAME))
  }
  list.push(path.join(os.tmpdir(), `${NAME}-${user()}`))
  return list
}

// A directory only this user can reach: not a link, owned by this uid, and no
// permission bits for group or others.
const secure = dir => {
  const st = fs.lstatSync(dir, { throwIfNoEntry: false })
  return (
    st !== undefined &&
    st.isDirectory() &&
    !st.isSymbolicLink() &&
    st.uid === process.getuid() &&
    (st.mode & 0o077) === 0
  )
}

// The socket the app serves on: the first candidate it can make secure.
const serverPath = () => {
  if (process.platform === 'win32') return `\\\\.\\pipe\\${NAME}-${user()}`
  const problems = []
  for (const dir of candidates()) {
    try {
      fs.mkdirSync(dir, { recursive: false, mode: 0o700 })
    } catch (e) {
      if (e.code !== 'EEXIST') {
        problems.push(`${dir}: ${e.code}`)
        continue
      }
    }
    if (secure(dir)) return path.join(dir, 'agent.sock')
    problems.push(`${dir} is not this user's alone`)
  }
  throw new Error(
    `no private folder for the agent socket (${problems.join('; ')})`,
  )
}

// The sockets an MCP server may connect to, in the order the app tries them.
const clientPaths = () =>
  process.platform === 'win32'
    ? [`\\\\.\\pipe\\${NAME}-${user()}`]
    : candidates()
        .filter(dir => secure(dir))
        .map(dir => path.join(dir, 'agent.sock'))
        .filter(file => fs.existsSync(file))

module.exports = { serverPath, clientPaths }
