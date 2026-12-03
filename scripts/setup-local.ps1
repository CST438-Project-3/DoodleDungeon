[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'

$repositoryRoot = Split-Path -Parent $PSScriptRoot
$backendExample = Join-Path $repositoryRoot 'api-backend\.env.example'
$backendEnvironment = Join-Path $repositoryRoot 'api-backend\.env'
$frontendExample = Join-Path $repositoryRoot 'app-frontend\.env.example'
$frontendEnvironment = Join-Path $repositoryRoot 'app-frontend\.env'

function Copy-ExampleIfMissing {
    param(
        [Parameter(Mandatory = $true)]
        [string]$Example,

        [Parameter(Mandatory = $true)]
        [string]$Destination
    )

    if (-not (Test-Path -LiteralPath $Example)) {
        throw "Required example file was not found: $Example"
    }

    if (Test-Path -LiteralPath $Destination) {
        Write-Host "Keeping existing $Destination"
        return
    }

    Copy-Item -LiteralPath $Example -Destination $Destination
    Write-Host "Created $Destination"
}

Copy-ExampleIfMissing -Example $backendExample -Destination $backendEnvironment
Copy-ExampleIfMissing -Example $frontendExample -Destination $frontendEnvironment

# RandomNumberGenerator.Create() works in both Windows PowerShell 5.1 and newer
# PowerShell versions. The newer static GetBytes() helper is not universally available.
$backendLines = @(Get-Content -LiteralPath $backendEnvironment)
$secretPattern = '^\s*APP_JWT_SECRET\s*='
$secretWasFound = $false
$secretWasGenerated = $false

$updatedBackendLines = foreach ($line in $backendLines) {
    if ($line -match $secretPattern) {
        $secretWasFound = $true
        $existingSecret = ($line -split '=', 2)[1].Trim().Trim('"').Trim("'")

        if ([string]::IsNullOrWhiteSpace($existingSecret)) {
            $secretBytes = New-Object byte[] 32
            $randomGenerator = [System.Security.Cryptography.RandomNumberGenerator]::Create()
            try {
                $randomGenerator.GetBytes($secretBytes)
            }
            finally {
                $randomGenerator.Dispose()
            }

            $generatedSecret = [Convert]::ToBase64String($secretBytes)
            $secretWasGenerated = $true
            "APP_JWT_SECRET=$generatedSecret"
        }
        else {
            $line
        }
    }
    else {
        $line
    }
}

if (-not $secretWasFound) {
    $secretBytes = New-Object byte[] 32
    $randomGenerator = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try {
        $randomGenerator.GetBytes($secretBytes)
    }
    finally {
        $randomGenerator.Dispose()
    }

    $generatedSecret = [Convert]::ToBase64String($secretBytes)
    $updatedBackendLines += "APP_JWT_SECRET=$generatedSecret"
    $secretWasGenerated = $true
}

if ($secretWasGenerated) {
    Set-Content -LiteralPath $backendEnvironment -Value $updatedBackendLines -Encoding UTF8
    Write-Host 'Generated a local APP_JWT_SECRET in api-backend/.env.'
}
else {
    Write-Host 'Keeping the existing APP_JWT_SECRET in api-backend/.env.'
}

Write-Host ''
Write-Host 'Local environment files are ready.'
Write-Host 'Add your OAuth client IDs and secrets to api-backend/.env.'
Write-Host 'Add the matching EXPO_PUBLIC client IDs to app-frontend/.env.'
Write-Host 'Then start the local API with: docker compose up -d api'
