param(
  [string]$GasUrl = "https://script.google.com/macros/s/AKfycbw6lYZ5FE2wI3M8dv4DIaop8LFl1ywR_f6vWzobddW9egXrM-dblZU4Qk8FKMbcxHxb/exec",
  [string]$DoctorUrl = "https://8807p3.github.io/opdcase/doctor.html",
  [string]$PatientUrl = "https://8807p3.github.io/opdcase/",
  [string]$Pin = "",
  [string]$LogDir = "C:\cm\log\CheckV2ClientLog",
  [int]$PollMs = 1000,
  [switch]$FromStart,
  [switch]$DryRun,
  [switch]$Headless
)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$configPath = Join-Path $scriptDir "bridge.config.json"
if (Test-Path $configPath) {
  try {
    $cfg = Get-Content -Path $configPath -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($cfg.gasUrl -and -not $PSBoundParameters.ContainsKey("GasUrl")) { $GasUrl = [string]$cfg.gasUrl }
    if ($cfg.doctorUrl -and -not $PSBoundParameters.ContainsKey("DoctorUrl")) { $DoctorUrl = [string]$cfg.doctorUrl }
    if ($cfg.patientUrl -and -not $PSBoundParameters.ContainsKey("PatientUrl")) { $PatientUrl = [string]$cfg.patientUrl }
    if ($cfg.pin -and -not $PSBoundParameters.ContainsKey("Pin")) { $Pin = [string]$cfg.pin }
    if ($cfg.logDir -and -not $PSBoundParameters.ContainsKey("LogDir")) { $LogDir = [string]$cfg.logDir }
    if ($cfg.pollMs -and -not $PSBoundParameters.ContainsKey("PollMs")) { $PollMs = [int]$cfg.pollMs }
  } catch {
    Write-Warning "讀取 bridge.config.json 失敗，改用預設參數：$($_.Exception.Message)"
  }
}

$utf8Strict = New-Object System.Text.UTF8Encoding($false, $true)
$big5Encoding = [System.Text.Encoding]::GetEncoding(950)

function ConvertFrom-LogBytes {
  param([byte[]]$Bytes)
  if (-not $Bytes -or $Bytes.Length -eq 0) { return "" }
  try {
    return $utf8Strict.GetString($Bytes)
  } catch {
    return $big5Encoding.GetString($Bytes)
  }
}

function Read-NewLogLines {
  param(
    [string]$Path,
    [ref]$Offset,
    [ref]$PartialLine
  )
  if (-not (Test-Path $Path)) { return @() }

  $newBytes = $null
  for ($attempt = 1; $attempt -le 3; $attempt++) {
    $fs = $null
    try {
      $share = [System.IO.FileShare]::ReadWrite -bor [System.IO.FileShare]::Delete
      $fs = New-Object System.IO.FileStream($Path, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, $share)
      if ($fs.Length -lt $Offset.Value) {
        $Offset.Value = 0
        $PartialLine.Value = ""
      }
      $diff = $fs.Length - $Offset.Value
      if ($diff -le 0) {
        return @()
      }
      $null = $fs.Seek($Offset.Value, [System.IO.SeekOrigin]::Begin)
      $buf = New-Object byte[] $diff
      $readTotal = 0
      while ($readTotal -lt $diff) {
        $n = $fs.Read($buf, $readTotal, $diff - $readTotal)
        if ($n -le 0) { break }
        $readTotal += $n
      }
      if ($readTotal -gt 0) {
        if ($readTotal -lt $buf.Length) {
          $newBytes = $buf[0..($readTotal - 1)]
        } else {
          $newBytes = $buf
        }
        $Offset.Value += $readTotal
      }
      break
    } catch [System.IO.IOException] {
      if ($attempt -eq 3) {
        return @("__WARN__:讀取 Log 檔案衝突（已重試 3 次）：$($_.Exception.Message)")
      }
      Start-Sleep -Milliseconds 100
    } finally {
      if ($fs) { $fs.Dispose() }
    }
  }

  if (-not $newBytes -or $newBytes.Length -eq 0) { return @() }
  $text = $PartialLine.Value + (ConvertFrom-LogBytes -Bytes $newBytes)
  $text = $text -replace "`r`n", "`n"
  $parts = $text -split "`n", -1
  if ($parts.Length -le 1) {
    $PartialLine.Value = $parts[0]
    return @()
  }
  $PartialLine.Value = $parts[$parts.Length - 1]
  return $parts[0..($parts.Length - 2)]
}

function Send-BridgeEvent {
  param(
    [string]$EventName,
    [int]$Kseq,
    [string]$EventTime,
    [scriptblock]$LogCallback
  )
  $stamp = Get-Date -Format "HH:mm:ss"
  $label = if ($EventName -eq "patient_checkin") { "插卡報到" } else { "護理師叫號" }

  if ($DryRun) {
    & $LogCallback "[$stamp] [DryRun] $label ${Kseq}號 ($EventTime)"
    return
  }

  $bodyObj = @{
    action = "checkinBridge"
    pin    = $Pin
    event  = $EventName
    kseq   = $Kseq
    time   = $EventTime
  }
  $jsonBody = $bodyObj | ConvertTo-Json -Compress
  $utf8Bytes = [System.Text.Encoding]::UTF8.GetBytes($jsonBody)

  try {
    $res = Invoke-RestMethod -Uri $GasUrl -Method Post -ContentType "application/json; charset=utf-8" -Body $utf8Bytes -TimeoutSec 15
    if ($res.ok) {
      & $LogCallback "[$stamp] $label ${Kseq}號 -> OK ($($res.action))"
    } else {
      & $LogCallback "[$stamp] ⚠ $label ${Kseq}號 失敗：$($res.error)"
    }
  } catch {
    & $LogCallback "[$stamp] ⚠ 連線 GAS 失敗：$($_.Exception.Message)"
  }
}

$state = @{
  recentEvents   = @{}
  currentDate    = ""
  currentLogPath = ""
  byteOffset     = [long]0
  partialLine    = ""
  paused         = $false
}

function Invoke-PollTick {
  param([scriptblock]$LogCallback)

  if ($state.paused) { return }

  $today = Get-Date -Format "yyyy-MM-dd"
  if ($today -ne $state.currentDate) {
    $state.currentDate = $today
    $state.currentLogPath = Join-Path $LogDir "$today.txt"
    $state.partialLine = ""
    if ((Test-Path $state.currentLogPath) -and -not $FromStart) {
      $state.byteOffset = (Get-Item $state.currentLogPath).Length
      & $LogCallback "[$(Get-Date -Format 'HH:mm:ss')] 監看今日檔案：$today.txt (Offset $($state.byteOffset))"
    } else {
      $state.byteOffset = 0
      & $LogCallback "[$(Get-Date -Format 'HH:mm:ss')] 等待／監看檔案：$today.txt"
    }
  }

  $offsetRef = [ref]$state.byteOffset
  $partialRef = [ref]$state.partialLine
  $lines = Read-NewLogLines -Path $state.currentLogPath -Offset $offsetRef -PartialLine $partialRef
  $state.byteOffset = $offsetRef.Value
  $state.partialLine = $partialRef.Value

  foreach ($rawLine in $lines) {
    $line = $rawLine.Trim()
    if (-not $line) { continue }
    if ($line.StartsWith("__WARN__:")) {
      & $LogCallback "[$(Get-Date -Format 'HH:mm:ss')] ⚠ $($line.Substring(9))"
      continue
    }

    # 資安紅線：嚴格略過含身分證字號的 Log 行
    if ($line -match "插卡報到\s+IIDNO") { continue }

    $eventName = $null
    $kseq = 0
    $eventTime = ""

    if ($line -match "^(\d{2}:\d{2}:\d{2})\s*:\s*更新狀態-診間\s+號碼：(\d+)\s+狀態：Checked$") {
      $eventTime = $matches[1]
      $kseq = [int]$matches[2]
      $eventName = "patient_checkin"
    } elseif ($line -match "^(\d{2}:\d{2}:\d{2})\s*:\s*叫號\s+.*?這次叫號：(\d+)$") {
      $eventTime = $matches[1]
      $kseq = [int]$matches[2]
      $eventName = "patient_called"
    }

    if ($eventName -and $kseq -gt 0) {
      $dedupKey = "$eventName|$kseq"
      $now = Get-Date
      if ($state.recentEvents.ContainsKey($dedupKey) -and (($now - $state.recentEvents[$dedupKey]).TotalSeconds -lt 3)) {
        continue
      }
      $state.recentEvents[$dedupKey] = $now
      Send-BridgeEvent -EventName $eventName -Kseq $kseq -EventTime $eventTime -LogCallback $LogCallback
    }
  }
}

if ($Headless) {
  if (-not $Pin -and -not $DryRun) {
    $Pin = Read-Host "請輸入診間看板密碼 (DOCTOR_PIN)"
  }
  Write-Host "OPD 報到機 Log Bridge (Headless) 啟動：$LogDir" -ForegroundColor Cyan
  while ($true) {
    Invoke-PollTick -LogCallback { param($msg) Write-Host $msg }
    Start-Sleep -Milliseconds $PollMs
  }
  exit 0
}

# --- GUI 模式 ---
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

if (-not $Pin -and -not $DryRun) {
  $pinForm = New-Object System.Windows.Forms.Form
  $pinForm.Text = "輸入看板密碼"
  $pinForm.Size = New-Object System.Drawing.Size(320, 150)
  $pinForm.StartPosition = "CenterScreen"
  $pinForm.FormBorderStyle = "FixedDialog"
  $pinForm.MaximizeBox = $false

  $lbl = New-Object System.Windows.Forms.Label
  $lbl.Text = "請輸入診間看板密碼 (DOCTOR_PIN)："
  $lbl.Location = New-Object System.Drawing.Point(16, 16)
  $lbl.AutoSize = $true
  $pinForm.Controls.Add($lbl)

  $txtPin = New-Object System.Windows.Forms.TextBox
  $txtPin.Location = New-Object System.Drawing.Point(16, 42)
  $txtPin.Width = 270
  $txtPin.UseSystemPasswordChar = $true
  $pinForm.Controls.Add($txtPin)

  $btnOk = New-Object System.Windows.Forms.Button
  $btnOk.Text = "確定啟動"
  $btnOk.Location = New-Object System.Drawing.Point(200, 74)
  $btnOk.DialogResult = [System.Windows.Forms.DialogResult]::OK
  $pinForm.AcceptButton = $btnOk
  $pinForm.Controls.Add($btnOk)

  if ($pinForm.ShowDialog() -ne [System.Windows.Forms.DialogResult]::OK) {
    exit 0
  }
  $Pin = $txtPin.Text.Trim()
}

$form = New-Object System.Windows.Forms.Form
$form.Text = "OPD 報到連動小幫手"
$form.Size = New-Object System.Drawing.Size(480, 400)
$form.MinimumSize = New-Object System.Drawing.Size(440, 340)
$form.StartPosition = "CenterScreen"
$form.BackColor = [System.Drawing.Color]::FromArgb(248, 250, 252)
$form.Font = New-Object System.Drawing.Font("Microsoft JhengHei UI", 9.5)

$lblStatus = New-Object System.Windows.Forms.Label
$lblStatus.Text = "● 監看中"
$lblStatus.ForeColor = [System.Drawing.Color]::FromArgb(22, 163, 74)
$lblStatus.Font = New-Object System.Drawing.Font("Microsoft JhengHei UI", 10.5, [System.Drawing.FontStyle]::Bold)
$lblStatus.Location = New-Object System.Drawing.Point(16, 14)
$lblStatus.AutoSize = $true
$form.Controls.Add($lblStatus)

$lblPath = New-Object System.Windows.Forms.Label
$lblPath.Text = "目錄：$LogDir"
$lblPath.ForeColor = [System.Drawing.Color]::FromArgb(100, 116, 139)
$lblPath.Location = New-Object System.Drawing.Point(16, 38)
$lblPath.Size = New-Object System.Drawing.Size(435, 20)
$form.Controls.Add($lblPath)

$btnDoctor = New-Object System.Windows.Forms.Button
$btnDoctor.Text = "開啟診間看板"
$btnDoctor.Location = New-Object System.Drawing.Point(16, 68)
$btnDoctor.Size = New-Object System.Drawing.Size(140, 34)
$btnDoctor.BackColor = [System.Drawing.Color]::FromArgb(37, 99, 235)
$btnDoctor.ForeColor = [System.Drawing.Color]::White
$btnDoctor.FlatStyle = "Flat"
$btnDoctor.Add_Click({ Start-Process $DoctorUrl })
$form.Controls.Add($btnDoctor)

$btnPatient = New-Object System.Windows.Forms.Button
$btnPatient.Text = "開啟問卷網頁"
$btnPatient.Location = New-Object System.Drawing.Point(164, 68)
$btnPatient.Size = New-Object System.Drawing.Size(120, 34)
$btnPatient.BackColor = [System.Drawing.Color]::White
$btnPatient.FlatStyle = "Flat"
$btnPatient.Add_Click({ Start-Process $PatientUrl })
$form.Controls.Add($btnPatient)

$btnToggle = New-Object System.Windows.Forms.Button
$btnToggle.Text = "暫停監看"
$btnToggle.Location = New-Object System.Drawing.Point(292, 68)
$btnToggle.Size = New-Object System.Drawing.Size(80, 34)
$btnToggle.BackColor = [System.Drawing.Color]::White
$btnToggle.FlatStyle = "Flat"
$form.Controls.Add($btnToggle)

$btnTray = New-Object System.Windows.Forms.Button
$btnTray.Text = "縮至右下"
$btnTray.Location = New-Object System.Drawing.Point(378, 68)
$btnTray.Size = New-Object System.Drawing.Size(74, 34)
$btnTray.BackColor = [System.Drawing.Color]::White
$btnTray.FlatStyle = "Flat"
$form.Controls.Add($btnTray)

$txtLog = New-Object System.Windows.Forms.TextBox
$txtLog.Location = New-Object System.Drawing.Point(16, 114)
$txtLog.Size = New-Object System.Drawing.Size(436, 230)
$txtLog.Anchor = "Top,Bottom,Left,Right"
$txtLog.Multiline = $true
$txtLog.ReadOnly = $true
$txtLog.ScrollBars = "Vertical"
$txtLog.BackColor = [System.Drawing.Color]::White
$txtLog.Font = New-Object System.Drawing.Font("Consolas", 9.5)
$form.Controls.Add($txtLog)

$notifyIcon = New-Object System.Windows.Forms.NotifyIcon
$notifyIcon.Icon = [System.Drawing.SystemIcons]::Application
$notifyIcon.Text = "OPD 報到連動小幫手"
$notifyIcon.Visible = $true

$script:allowExit = $false
$trayMenu = New-Object System.Windows.Forms.ContextMenuStrip
$null = $trayMenu.Items.Add("顯示視窗", $null, {
  $form.Show()
  $form.WindowState = "Normal"
  $form.Activate()
})
$null = $trayMenu.Items.Add("開啟診間看板", $null, { Start-Process $DoctorUrl })
$null = $trayMenu.Items.Add("結束程式", $null, {
  $script:allowExit = $true
  $form.Close()
})
$notifyIcon.ContextMenuStrip = $trayMenu
$notifyIcon.Add_DoubleClick({
  $form.Show()
  $form.WindowState = "Normal"
  $form.Activate()
})

$appendGuiLog = {
  param([string]$msg)
  if ($txtLog.Lines.Count -gt 200) {
    $txtLog.Lines = $txtLog.Lines[($txtLog.Lines.Count - 150)..($txtLog.Lines.Count - 1)]
  }
  $txtLog.AppendText($msg + "`r`n")
}

$btnToggle.Add_Click({
  $state.paused = -not $state.paused
  if ($state.paused) {
    $lblStatus.Text = "○ 已暫停"
    $lblStatus.ForeColor = [System.Drawing.Color]::FromArgb(100, 116, 139)
    $btnToggle.Text = "繼續監看"
    & $appendGuiLog "[$(Get-Date -Format 'HH:mm:ss')] 已暫停監看"
  } else {
    $lblStatus.Text = "● 監看中"
    $lblStatus.ForeColor = [System.Drawing.Color]::FromArgb(22, 163, 74)
    $btnToggle.Text = "暫停監看"
    & $appendGuiLog "[$(Get-Date -Format 'HH:mm:ss')] 恢復監看"
  }
})

$btnTray.Add_Click({ $form.Hide() })

$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = $PollMs
$timer.Add_Tick({
  $timer.Stop()
  try {
    Invoke-PollTick -LogCallback $appendGuiLog
  } finally {
    $timer.Start()
  }
})

$form.Add_Shown({
  & $appendGuiLog "[$(Get-Date -Format 'HH:mm:ss')] 啟動成功"
  Invoke-PollTick -LogCallback $appendGuiLog
  $timer.Start()
})

$form.Add_FormClosing({
  param($src, $e)
  if (-not $script:allowExit) {
    $ans = [System.Windows.Forms.MessageBox]::Show(
      "確定要關閉報到連動監控嗎？`n關閉後將不再自動同步插卡與叫號紀錄。`n（若只想隱藏視窗，請按「否」後改點「縮至右下」）",
      "確認關閉",
      [System.Windows.Forms.MessageBoxButtons]::YesNo,
      [System.Windows.Forms.MessageBoxIcon]::Question
    )
    if ($ans -ne [System.Windows.Forms.DialogResult]::Yes) {
      $e.Cancel = $true
      return
    }
  }
  $timer.Stop()
  $notifyIcon.Visible = $false
  $notifyIcon.Dispose()
})

[void][System.Windows.Forms.Application]::Run($form)
