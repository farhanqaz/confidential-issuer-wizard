import { ChainClient, keypairSigner, CircuitProver } from "stellar-confidential-token-sdk";
import { loadCircuit } from "stellar-confidential-token-sdk/proving/artifacts";

export function makeClient(dep) {
  return new ChainClient({
    rpcUrl: dep.rpcUrl,
    networkPassphrase: dep.passphrase,
    contracts: { token: dep.token, verifier: dep.verifier, auditor: dep.auditorRegistry },
  });
}

export function signerOf(secret, dep) {
  return keypairSigner(secret, dep.passphrase);
}

let _provers = null;
/** CircuitProver initialization is slow (loads ACIR + bb.js); create once per process. */
export function provers() {
  if (!_provers) {
    _provers = {
      register: new CircuitProver(loadCircuit("register")),
      transfer: new CircuitProver(loadCircuit("transfer")),
      withdraw: new CircuitProver(loadCircuit("withdraw")),
    };
  }
  return _provers;
}

export function explorerTx(dep, hash) {
  return `${dep.explorer}/tx/${hash}`;
}
