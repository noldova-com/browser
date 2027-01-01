# @license
# Copyright (c) Noldova.
#
# This source code is licensed under the license found in the
# LICENSE file in the root directory of this source tree.

# Sends the steps it gets to the system as a mouse and a keyboard do, and says which program is in front.
param([string]$steps)
# The step it takes next, for the message when the script fails or runs out of time.
function Say([string]$step) { [Console]::Error.WriteLine("step $step") }
Say 'compile'
$members = '
[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
[DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
[DllImport("user32.dll")] public static extern void mouse_event(uint flags, uint x, uint y, uint data, System.UIntPtr extra);
[DllImport("user32.dll")] public static extern void keybd_event(byte key, byte scan, uint flags, System.UIntPtr extra);
[DllImport("user32.dll")] public static extern short VkKeyScan(char c);
[DllImport("user32.dll")] public static extern System.IntPtr GetForegroundWindow();
[DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(System.IntPtr w, out uint pid);
public static uint Owner(System.IntPtr w) { uint pid; GetWindowThreadProcessId(w, out pid); return pid; }'
$u = Add-Type -Namespace Noldova -Name Input -MemberDefinition $members -PassThru | Where-Object Name -eq 'Input'
[void]$u::SetProcessDPIAware()
$none = [UIntPtr]::Zero
$names = @{ enter = 0x0D; left = 0x25 }
foreach ($step in $steps.Split(' ')) {
  Say $step
  $kind, $a, $b = $step.Split(',')
  if ($kind -eq 'move') { [void]$u::SetCursorPos([int]$a, [int]$b); $u::mouse_event(1, 0, 0, 0, $none) }
  if ($kind -eq 'down') { $u::mouse_event(2, 0, 0, 0, $none) }
  if ($kind -eq 'up') { $u::mouse_event(4, 0, 0, 0, $none) }
  if ($kind -eq 'text') { foreach ($c in $a.ToCharArray()) { $k = $u::VkKeyScan($c); $v = [byte]($k -band 0xFF); $s = ($k -band 0x100) -ne 0; if ($s) { $u::keybd_event(0x10, 0, 0, $none) }; $u::keybd_event($v, 0, 0, $none); $u::keybd_event($v, 0, 2, $none); if ($s) { $u::keybd_event(0x10, 0, 2, $none) }; Start-Sleep -Milliseconds 25 } }
  if ($kind -eq 'key') {
    if ($names.ContainsKey($a)) { $v = [byte]$names[$a] } else { $v = [byte][char]$a.ToUpper() }
    $held = @(); if ($b -like '*m*') { $held += [byte]0x11 }; if ($b -like '*s*') { $held += [byte]0x10 }; if ($b -like '*a*') { $held += [byte]0x12 }
    foreach ($h in $held) { $u::keybd_event($h, 0, 0, $none) }
    $u::keybd_event($v, 0, 0, $none); Start-Sleep -Milliseconds 40; $u::keybd_event($v, 0, 2, $none)
    foreach ($h in $held) { $u::keybd_event($h, 0, 2, $none) }
  }
  if ($kind -eq 'front') { $id = $u::Owner($u::GetForegroundWindow()); Write-Output (Get-Process -Id $id).Path }
  if ($kind -eq 'shot') { Add-Type -AssemblyName System.Windows.Forms, System.Drawing; $s = [System.Windows.Forms.SystemInformation]::VirtualScreen; $i = New-Object System.Drawing.Bitmap $s.Width, $s.Height; [System.Drawing.Graphics]::FromImage($i).CopyFromScreen($s.Location, [System.Drawing.Point]::Empty, $s.Size); $i.Save("$a.png") }
  Start-Sleep -Milliseconds 50
}
