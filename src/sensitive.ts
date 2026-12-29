// Shared by the browser and the offline Git companion. Keep this module dependency-free.
export const sensitive =
  /(?:^|\/)(?:\.env(?:\..*)?|\.npmrc|\.netrc|\.pypirc|\.git-credentials|\.htpasswd|\.aws|\.ssh|\.gnupg|\.kube|id_(?:rsa|ed25519|dsa|ecdsa)(?:\.pub)?|(?:credentials?|secrets?|service[-_]?account|auth)(?:[._-].*)?|[^/]*\.(?:key|pem|p12|pfx|jks|keystore|kdbx))(?=\/|$)/i
