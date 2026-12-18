# Runs the challenge checker from a fixed revision in a child PowerShell session.
[CmdletBinding()]
param(
    [switch]$AllSites,
    [switch]$Live,
    [string]$Chrome = "$env:ProgramFiles\Google\Chrome\Application\chrome.exe"
)
$ErrorActionPreference = 'Stop'
$revision = '0cd82ff6903be79df42efb6abe1b42741f71594b'
$repository = 'https://github.com/cognizant-ai-labs/agentic-web.git'
$root = Join-Path $PSScriptRoot "..\.tmp\checker-$revision"
$sites = @('hub')
if ($AllSites) { $sites += 'air', 'stay' }
if (!(Test-Path -LiteralPath $Chrome -PathType Leaf)) { throw 'Set -Chrome to the path of chrome.exe.' }
$node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
if (!(Test-Path -LiteralPath $root)) {
    git init --quiet $root
    if ($LASTEXITCODE) { throw 'Could not initialize the checker directory.' }
    git -C $root fetch --quiet --depth=1 $repository $revision
    if ($LASTEXITCODE) { throw 'Could not download the pinned challenge checker.' }
    git -C $root checkout --quiet --detach $revision
    if ($LASTEXITCODE) { throw 'Could not check out the pinned checker.' }
}
$head = git -C $root rev-parse HEAD
if ($LASTEXITCODE -or $head -ne $revision) { throw 'Unexpected checker revision. Check the .tmp folder.' }
$changes = git -C $root status --porcelain --ignored
if ($LASTEXITCODE -or $changes) { throw 'Checker directory is not clean. No key was requested.' }
$checker = Join-Path $root 'conformance\check_site.mjs'
$secret = $null
$previous = $env:CONFORMANCE_OTARI_API_KEY
try {
    $options = @('--chrome', $Chrome)
    if (!$Live) {
        $options += '--scripted-only'
    } else {
        Write-Host "This live check can spend Otari credit on $($sites.Count) site(s). Use a capped US key. Ctrl+C cancels."
        $secret = Read-Host 'Otari US key (hidden)' -AsSecureString
        $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
        try {
            $env:CONFORMANCE_OTARI_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr).Trim()
        } finally {
            [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
        }
        if ($env:CONFORMANCE_OTARI_API_KEY -notmatch '^otk_' -or $env:CONFORMANCE_OTARI_API_KEY -match '^otk_v1_eu_') {
            throw 'The published default uses the US gateway. Use the Hub sign-in for EU keys.'
        }
    }
    $failed = $false
    foreach ($site in $sites) {
        $url = "https://waymesh-$site.vercel.app/"
        Write-Host "Checking $url"
        $lines = & $node $checker $url @options
        $ok = $LASTEXITCODE -eq 0 -and ($lines -match '^Result: PASS')
        $modelPassed = [bool]($lines -match '^PASS\s+P2 page\.model')
        if (!$Live -and $ok) {
            Write-Host "$site PASS (scripted only, P2 skipped)"
        } elseif ($ok -and $modelPassed) {
            Write-Host "$site PASS including P2 page.model"
        } else {
            $failed = $true
            foreach ($line in $lines) {
                if ($line -match '^(\w+)\s+([SP]\d+ [\w.]+):' -and $Matches[1] -ne 'PASS') {
                    Write-Host "$site $($Matches[1]) $($Matches[2])"
                }
            }
            Write-Host "$site did not meet the requested checks. Check connectivity, model access and budget."
        }
    }
    if ($failed) { throw 'Verification incomplete.' }
} finally {
    $env:CONFORMANCE_OTARI_API_KEY = $previous
    if ($secret) { $secret.Dispose() }
}
