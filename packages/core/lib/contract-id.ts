import { Address, StrKey, hash, xdr } from "@stellar/stellar-base";
import { Result, TaggedError } from "better-result";

export type ContractDeployment = { readonly deployer: string; readonly salt: string };

export class ContractDeploymentError extends TaggedError("ContractDeploymentError")<{
  deployer: string;
  salt: string;
  message: string;
  cause: unknown;
}> {}

const SALT = /^[0-9a-f]{64}$/;

export function contractId(
  { deployer, salt }: ContractDeployment,
  networkPassphrase: string,
): Result<string, ContractDeploymentError> {
  const failed = (cause: unknown) =>
    new ContractDeploymentError({
      deployer,
      salt,
      message: `A contract ID needs a G… deployer and a 32-byte hex salt, got ${deployer} and ${salt}`,
      cause,
    });
  if (!SALT.test(salt)) {
    return Result.err(failed(undefined));
  }
  return Result.try({
    try: () =>
      StrKey.encodeContract(
        hash(
          xdr.HashIdPreimage.envelopeTypeContractId(
            new xdr.HashIdPreimageContractId({
              networkId: hash(Buffer.from(networkPassphrase)),
              contractIdPreimage: xdr.ContractIdPreimage.contractIdPreimageFromAddress(
                new xdr.ContractIdPreimageFromAddress({
                  address: Address.fromString(deployer).toScAddress(),
                  salt: Buffer.from(salt, "hex"),
                }),
              ),
            }),
          ).toXDR(),
        ),
      ),
    catch: failed,
  });
}
