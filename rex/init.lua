-- Keybinds ported from ghostty (home/.config/ghostty/config), which were
-- ported from tmux. Rex's own defaults stay active alongside these.
-- ctrl+shift is taken by Tinycast window management, so those binds use cmd+shift.

-- Splits
rex.bind("cmd+shift+\\", "pane.split.right")
rex.bind("ctrl+-", "pane.split.down")
rex.bind("cmd+shift+s", "pane.split.auto")
rex.bind("ctrl+alt+h", "pane.split.left")
rex.bind("ctrl+alt+j", "pane.split.down")
rex.bind("ctrl+alt+k", "pane.split.up")
rex.bind("ctrl+alt+l", "pane.split.right")

-- Resize. ctrl+[ is ESC, so left sits on cmd+shift+[
rex.bind("ctrl+=", "pane.resize", { direction = "up", amount = 2 })
rex.bind("ctrl+]", "pane.resize", { direction = "right", amount = 2 })
rex.bind("cmd+shift+[", "pane.resize", { direction = "left", amount = 2 })
rex.bind("ctrl+delete", "pane.balance")

-- Pane lifecycle
rex.bind("cmd+shift+x", "pane.close")
rex.bind("cmd+shift+m", "pane.zoom")
rex.bind("cmd+shift+r", "client.config.reload")

-- Pane navigation. Plain ctrl+h/j/k/l is left for vim and fish
rex.bind("cmd+shift+h", "pane.focus.left")
rex.bind("cmd+shift+j", "pane.focus.down")
rex.bind("cmd+shift+k", "pane.focus.up")
rex.bind("cmd+shift+l", "pane.focus.right")
rex.bind("cmd+shift+p", "pane.focus_previous")
rex.bind("cmd+shift+space", "pane.focus_next")
