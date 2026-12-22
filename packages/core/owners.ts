export { DatabaseError, type Database } from "./lib/database.ts";
export {
  API_KEYS_PER_OWNER,
  ApiKeyNotFoundError,
  ApiKeysFullError,
  UnifiedWalletNotFoundError,
  UnifiedWalletsFullError,
  UnknownApiKeyError,
  createOwnerService,
  type ApiKeyRecord,
  type IssuedApiKey,
  type Limited,
  type OwnerService,
  type OwnerServiceDeps,
  type UnifiedWallet,
} from "./lib/owners/owners.ts";
export {
  WALLET_NAME_MAX_LENGTH,
  WalletNameEmptyError,
  WalletNameTooLongError,
  parseWalletName,
  walletNameLength,
  type WalletNameError,
} from "./lib/owners/wallet-names.ts";
