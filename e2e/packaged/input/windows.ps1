# @license
# Copyright (c) Noldova.
#
# This source code is licensed under the license found in the
# LICENSE file in the root directory of this source tree.

# Sends the steps it gets to the system as a mouse and a keyboard do, and says which program is in front.
param([string]$steps, [string]$file)
# With "serve" it takes one call after another from its input, and its words go out in one order with the calls' ends.
$serves = $steps -eq 'serve'
if ($serves) { [Console]::SetError([Console]::Out) }
# The step it takes next, for the message when the script fails or runs out of time.
function Say([string]$step) { [Console]::Error.WriteLine("step $step") }
# Ends the script at the step it takes, so a press that is refused is never sent.
function Stop-Input([string]$reason) { [Console]::Error.WriteLine("stop $reason"); exit 1 }
# The exception of a .NET method would end only its statement, and the call would then succeed without what it is for. A command's own error, such as
# that of a process that can't be stopped, still goes on.
trap { [Console]::Error.WriteLine($_); exit 1 }
Say 'compile'
. "$PSScriptRoot/windows-system.ps1"
$none = [UIntPtr]::Zero
$names = @{ enter = 0x0D; left = 0x25 }
# A hosted machine's first sign-in can leave Windows' own page on privacy over the whole screen; the Start menu opens once that page is gone, and a
# program of the system can open its window later. They give way only where a step says so, which system-input.ts does on GitHub's own machines alone.
$startMenu = 'StartMenuExperienceHost', 'SearchHost'
function Read-Name([IntPtr]$window) {
  $name = (Get-Process -Id ($u::Owner($window)) -ErrorAction SilentlyContinue).Name
  if ($name) { $name } else { 'an unknown program' }
}
# Acts on the window it is given and its own process alone. Escape goes to whatever has the keyboard, so only while that is the Start menu itself.
function Clear-Window([IntPtr]$window) {
  $name = Read-Name $window
  if ($name -eq 'WWAHost') { Stop-Process -Id ($u::Owner($window)) -Force }
  elseif ($name -notin $startMenu) { [void]$u::ShowWindow($window, 6) }
  elseif ($u::Owner($u::GetForegroundWindow()) -eq $u::Owner($window)) { $u::keybd_event(0x1B, 0, 0, $none); $u::keybd_event(0x1B, 0, 2, $none) }
}
# Waits until nothing was in the way for a while; the first look is enough when nothing is. The look gives the window in the way and why it is.
function Wait-Way([scriptblock]$look, [int]$calmRounds, [int]$rounds, [bool]$clears) {
  for ($n = $calm = 0; $n -lt $rounds; $n++) {
    $window, $reason = & $look
    if ($reason) { $calm = 0; if ($clears -and $window -ne [IntPtr]::Zero) { Clear-Window $window } }
    elseif ($n -eq 0 -or ++$calm -ge $calmRounds) { return }
    Start-Sleep -Milliseconds 500
  }
  if ($reason) { Stop-Input $reason }
  Stop-Input 'windows keep coming in the way'
}
function Find-StartPage {
  $window = $u::GetForegroundWindow(); $name = Read-Name $window
  $window; if ($name -in (@('WWAHost') + $startMenu)) { "$name stays in front" }
}
function Find-Cover([uint32]$app, [int]$x, [int]$y) {
  $window = $u::WindowAt($x, $y)
  $window
  if ($window -eq [IntPtr]::Zero) { 'Windows names no window where the mouse presses' }
  elseif ($u::Owner($window) -ne $app) { "the mouse is over a window of $(Read-Name $window), not the app's" }
}
function Send-Steps([string]$steps, [string]$file) {
  foreach ($step in $steps.Split(' ')) {
    Say $step
    $kind, $a, $b, $c, $d = $step.Split(',')
    if ($kind -eq 'move') { if (-not $u::SetCursorPos([int]$a, [int]$b)) { Stop-Input "the mouse didn't move" }; $u::mouse_event(1, 0, 0, 0, $none) }
    if ($kind -eq 'clear') { Stop-LinuxOffers; Wait-Way { Find-StartPage } 6 40 $true }
    if ($kind -eq 'on') { Wait-Way { Find-Cover $a $b $c } 2 $(if ($d) { 40 } else { 10 }) ($d -eq 'clear') }
    if ($kind -eq 'focus') {
      $window = $u::GetForegroundWindow()
      if ($window -eq [IntPtr]::Zero) { Stop-Input 'no window has the keyboard' }
      if ($u::Owner($window) -ne [uint32]$a) { Stop-Input "a window of $(Read-Name $window) has the keyboard, not the app's" }
    }
    if ($kind -eq 'down') {
      # Right before the press, since a window can come between two steps.
      if ($a) {
        if (-not $u::IsMouseAt([int]$b, [int]$c)) { Stop-Input "the mouse isn't where it should press" }
        $window, $reason = Find-Cover $a $b $c
        if ($reason) { Stop-Input $reason }
      }
      $u::mouse_event(2, 0, 0, 0, $none)
    }
    if ($kind -eq 'up') { $u::mouse_event(4, 0, 0, 0, $none) }
    if ($kind -eq 'text') { foreach ($letter in $a.ToCharArray()) { $k = $u::VkKeyScan($letter); $v = [byte]($k -band 0xFF); $s = ($k -band 0x100) -ne 0; if ($s) { $u::keybd_event(0x10, 0, 0, $none) }; $u::keybd_event($v, 0, 0, $none); $u::keybd_event($v, 0, 2, $none); if ($s) { $u::keybd_event(0x10, 0, 2, $none) }; Start-Sleep -Milliseconds 25 } }
    if ($kind -eq 'key') {
      if ($names.ContainsKey($a)) { $v = [byte]$names[$a] } else { $v = [byte][char]$a.ToUpper() }
      $held = @(); if ($b -like '*m*') { $held += [byte]0x11 }; if ($b -like '*s*') { $held += [byte]0x10 }; if ($b -like '*a*') { $held += [byte]0x12 }
      foreach ($h in $held) { $u::keybd_event($h, 0, 0, $none) }
      $u::keybd_event($v, 0, 0, $none); Start-Sleep -Milliseconds 40; $u::keybd_event($v, 0, 2, $none)
      foreach ($h in $held) { $u::keybd_event($h, 0, 2, $none) }
    }
    if ($kind -eq 'front') { Write-Output (Read-Name ($u::GetForegroundWindow())) }
    if ($kind -eq 'shot') { Add-Type -AssemblyName System.Windows.Forms, System.Drawing; $s = [System.Windows.Forms.SystemInformation]::VirtualScreen; $i = New-Object System.Drawing.Bitmap $s.Width, $s.Height; [System.Drawing.Graphics]::FromImage($i).CopyFromScreen($s.Location, [System.Drawing.Point]::Empty, $s.Size); $i.Save("$file.png") }
    Start-Sleep -Milliseconds 50
  }
}
if (-not $serves) { Send-Steps $steps $file; return }
# A line has the steps and, after a tab, the file of a picture.
$calls = New-Object IO.StreamReader([Console]::OpenStandardInput(), [Text.Encoding]::UTF8)
while ($null -ne ($call = $calls.ReadLine())) {
  $list, $picture = $call.Split("`t")
  $answer = Send-Steps $list $picture
  [Console]::Out.WriteLine("done $answer")
}
