# Use a separate ZIP reader and the original synthetic bytes, independent of the UI and scanner.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
Push-Location (Join-Path $PSScriptRoot '..')
try {
  $rows = node --input-type=module -e "import {fixture} from './src/sample.ts'; console.log(JSON.stringify(fixture))" | ConvertFrom-Json
  if ($LASTEXITCODE -ne 0 -or $rows.Count -ne 13) { throw 'Could not load the 13-file sample. Use Node.js 24.' }
  $cases = @(
    @{ Folder = 'app-corrected-flagged-*'; Omit = '.env.local' },
    @{ Folder = 'app-reinclusion-requires-*'; Omit = 'public/texture.bin' }
  )
  foreach ($case in $cases) {
    $dirs = @(Get-ChildItem -LiteralPath 'test-results' -Directory -Filter $case.Folder)
    if ($dirs.Count -ne 1) { throw 'Run both flagged-review Playwright downloads first.' }
    $expected = [Collections.Generic.Dictionary[string,byte[]]]::new([StringComparer]::Ordinal)
    foreach ($row in $rows) {
      if ($row[0] -ceq 'notes.md' -or $row[0] -ceq $case.Omit) { continue }
      if ($row[1] -is [string]) {
        $bytes = [Text.Encoding]::UTF8.GetBytes($row[1])
      } else {
        $bytes = [byte[]]$row[1]
      }
      $expected.Add($row[0], $bytes)
    }
    if ($expected.Count -ne 11) { throw 'Wrong fixture selection.' }
    $archive = [IO.Compression.ZipFile]::OpenRead((Join-Path $dirs[0].FullName 'download.zip'))
    $total = 0
    try {
      if ($archive.Entries.Count -ne 11) { throw 'Unexpected file count.' }
      foreach ($entry in $archive.Entries) {
        if (!$expected.ContainsKey($entry.FullName)) { throw 'Unexpected or duplicate name.' }
        $original = $expected[$entry.FullName]
        $stream = $entry.Open()
        try {
          if ($entry.Length -ne $original.Length) { throw 'Incorrect length.' }
          foreach ($byte in $original) {
            if ($byte -ne $stream.ReadByte()) { throw 'Incorrect file bytes.' }
          }
          if ($stream.ReadByte() -ne -1) { throw 'Unexpected trailing data.' }
        } finally { $stream.Dispose() }
        $total += $original.Length
        [void]$expected.Remove($entry.FullName)
      }
      if ($expected.Count) { throw 'Missing entry.' }
    } finally { $archive.Dispose() }
    Write-Output ("MATCH 11 paths and {0} payload bytes. Omitted notes.md and {1}." -f $total, $case.Omit)
  }
} finally { Pop-Location }
