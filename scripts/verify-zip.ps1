# Independent check for the synthetic folder download created by the Playwright suite.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$matchesFound = @(Get-ChildItem -LiteralPath (Join-Path $PSScriptRoot '../test-results') -Directory -Filter 'app-real-directory-chooser*')
if ($matchesFound.Count -ne 1) { throw 'Run the real directory chooser browser test first.' }
$root = $matchesFound[0].FullName
$expected = @('.dotfile','src/hello.ts','src/test.json','src/empty.txt','docs/çalışma-東京.md','bin/example.bin','example.html')
$seen = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
$zip = [IO.Compression.ZipFile]::OpenRead((Join-Path $root 'download.zip'))
try {
  if ($zip.Entries.Count -ne $expected.Count) { throw 'Unexpected entry count.' }
  foreach ($entry in $zip.Entries) {
    if ($entry.FullName -cnotin $expected -or !$seen.Add($entry.FullName)) { throw 'Unexpected or duplicate entry.' }
    $original = [IO.File]::ReadAllBytes((Join-Path (Join-Path $root 'fictional-project') $entry.FullName))
    $stream = $entry.Open()
    try {
      if ($entry.Length -ne $original.Length) { throw 'Length mismatch.' }
      foreach ($byte in $original) {
        if ($byte -ne $stream.ReadByte()) { throw 'Different file bytes.' }
      }
      if ($stream.ReadByte() -ne -1) { throw 'Unexpected trailing data.' }
    } finally { $stream.Dispose() }
    Write-Output ("MATCH {0} ({1} bytes)" -f $entry.FullName, $entry.Length)
  }
} finally { $zip.Dispose() }
Write-Output 'All seven names and payloads match the reviewed selection.'
