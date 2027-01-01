# @license
# Copyright (c) Noldova.
#
# This source code is licensed under the license found in the
# LICENSE file in the root directory of this source tree.

# Sends the steps it gets to the system as a mouse and a keyboard do, and says which program is in front.
param([string]$steps)
# The step it takes next, for the message when the script fails or runs out of time.
function Say([string]$step) { [Console]::Error.WriteLine("step $step") }
# Ends the script before the mouse or a key goes to a window it isn't meant for.
function Stop-Input([string]$reason) { [Console]::Error.WriteLine("stop $reason"); exit 1 }
Say 'compile'
$members = '
[StructLayout(LayoutKind.Sequential)] public struct Place { public int X; public int Y; }
[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
[DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
[DllImport("user32.dll")] public static extern void mouse_event(uint flags, uint x, uint y, uint data, System.UIntPtr extra);
[DllImport("user32.dll")] public static extern void keybd_event(byte key, byte scan, uint flags, System.UIntPtr extra);
[DllImport("user32.dll")] public static extern short VkKeyScan(char c);
[DllImport("user32.dll")] public static extern System.IntPtr GetForegroundWindow();
[DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(System.IntPtr w, out uint pid);
[DllImport("user32.dll")] public static extern bool GetCursorPos(out Place p);
[DllImport("user32.dll")] public static extern System.IntPtr WindowFromPoint(Place p);
[DllImport("user32.dll")] public static extern System.IntPtr GetAncestor(System.IntPtr w, uint which);
[DllImport("user32.dll")] public static extern bool ShowWindow(System.IntPtr w, int how);
public static System.IntPtr UnderMouse() { Place p; GetCursorPos(out p); return GetAncestor(WindowFromPoint(p), 2); }
public static uint Owner(System.IntPtr w) { uint pid; GetWindowThreadProcessId(w, out pid); return pid; }'
$u = Add-Type -Namespace Noldova -Name Input -MemberDefinition $members -PassThru | Where-Object Name -eq 'Input'
[void]$u::SetProcessDPIAware()
$none = [UIntPtr]::Zero
$names = @{ enter = 0x0D; left = 0x25 }
# A hosted machine's first sign-in can leave Windows' own page on privacy over the whole screen; the Start menu opens once that page is gone, and a
# program of the system can open its window later. Nobody else uses such a machine, so there they give way; a person's own computer keeps them.
$isHosted = $env:GITHUB_ACTIONS -eq 'true'
$startMenu = 'StartMenuExperienceHost', 'SearchHost'
function Read-Name([IntPtr]$window) { (Get-Process -Id $u::Owner($window) -ErrorAction SilentlyContinue).Name }
function Clear-Window([IntPtr]$window) {
  $name = Read-Name $window
  if ($name -eq 'WWAHost') { Stop-Process -Name WWAHost -Force }
  elseif ($name -in $startMenu) { $u::keybd_event(0x1B, 0, 0, $none); $u::keybd_event(0x1B, 0, 2, $none) }
  else { [void]$u::ShowWindow($window, 6) }
}
# Clears windows until none that is in the way came for a while; the first look is enough when none is there.
function Clear-Way([scriptblock]$find, [int]$rounds) {
  for ($n = $calm = 0; $n -lt 40; $n++) {
    $window = & $find
    if ($window -ne [IntPtr]::Zero) { Clear-Window $window; $calm = 0 }
    elseif ($n -eq 0 -or ++$calm -ge $rounds) { return }
    Start-Sleep -Milliseconds 500
  }
  Stop-Input "$(Read-Name $window) stays in the way"
}
function Find-StartPage { $w = $u::GetForegroundWindow(); if ((Read-Name $w) -in (@('WWAHost') + $startMenu)) { $w } else { [IntPtr]::Zero } }
function Find-Cover { $w = $u::UnderMouse(); if ($u::Owner($w) -ne [uint32]$a) { $w } else { [IntPtr]::Zero } }
foreach ($step in $steps.Split(' ')) {
  Say $step
  $kind, $a, $b = $step.Split(',')
  if ($kind -eq 'move') { [void]$u::SetCursorPos([int]$a, [int]$b); $u::mouse_event(1, 0, 0, 0, $none) }
  if ($kind -eq 'clear' -and $isHosted) { Clear-Way { Find-StartPage } 6 }
  if ($kind -eq 'on') {
    if ($isHosted) { Clear-Way { Find-Cover } 2 }
    $cover = Find-Cover
    if ($cover -ne [IntPtr]::Zero) { Stop-Input "the mouse is over a window of $(Read-Name $cover), not the app's" }
  }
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
