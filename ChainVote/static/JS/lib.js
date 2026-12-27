
/* Client-side crypto library for ChainVote */
(function (root) {
  'use strict';

  const enc = new TextEncoder();

  // Convert bytes and BigInt
  const toHex = (bytes) =>
    Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');

  const bigHex = n => n.toString(16);

  const hexBig = h => BigInt('0x' + h);

  // SHA-256
  async function sha256(data) {
    const bytes = typeof data === 'string'
      ? enc.encode(data)
      : data;

    if (!root.crypto?.subtle) {
      throw new Error('Secure Web Crypto is unavailable. Use HTTPS or localhost.');
    }

    return new Uint8Array(
      await root.crypto.subtle.digest('SHA-256', bytes)
    );
  }

  async function sha256Hex(data) {
    return toHex(await sha256(data));
  }

  // BigInt mathematics
  function modPow(base, exponent, modulus) {
    if (modulus <= 0n) throw new Error('Invalid modulus');

    let result = 1n;
    base = ((base % modulus) + modulus) % modulus;

    while (exponent > 0n) {
      if (exponent & 1n) {
        result = (result * base) % modulus;
      }

      exponent >>= 1n;
      base = (base * base) % modulus;
    }

    return result;
  }

  function gcd(a, b) {
    while (b !== 0n) {
      [a, b] = [b, a % b];
    }
    return a;
  }

  function modInverse(a, m) {
    let [oldR, r] = [a, m];
    let [oldS, s] = [1n, 0n];

    while (r !== 0n) {
      const q = oldR / r;
      [oldR, r] = [r, oldR - q * r];
      [oldS, s] = [s, oldS - q * s];
    }

    if (oldR !== 1n) {
      throw new Error('Modular inverse does not exist');
    }

    return ((oldS % m) + m) % m;
  }

  // Generate a random voting token
  function newToken() {
    const bytes = new Uint8Array(32);
    root.crypto.getRandomValues(bytes);
    return toHex(bytes);
  }

  // Message must match the Python backend exactly
  function voteMessage(electionId, token) {
    return electionId + ':' + token;
  }

  // Hash message into RSA integer
  // async function messageToInt(message, n) {
  //   const hash = await sha256(message);
  //   return BigInt('0x' + toHex(hash)) % n;
  // }

  // RSA Full Domain Hash (must match blind_sig.py)
  async function messageToInt(message, n) {
    const k = Math.ceil(n.toString(2).length / 8);
    const targetLength = k - 1;

    const messageBytes = enc.encode(message);
    let output = new Uint8Array(0);
    let counter = 0;

    while (output.length < targetLength) {
      // Four-byte big-endian counter
      const counterBytes = new Uint8Array(4);

      new DataView(counterBytes.buffer).setUint32(
        0,
        counter,
        false
      );

      // message || uint32_be(counter)
      const input = new Uint8Array(
        messageBytes.length + counterBytes.length
      );

      input.set(messageBytes, 0);
      input.set(counterBytes, messageBytes.length);

      // SHA-256 block
      const block = await sha256(input);

      // Append block to output
      const combined = new Uint8Array(
        output.length + block.length
      );

      combined.set(output);
      combined.set(block, output.length);

      output = combined;
      counter++;
    }

    // Exactly the first k-1 bytes, matching Python
    const result = output.slice(0, targetLength);

    return BigInt('0x' + toHex(result));
  }


  // Generate random invertible blinding factor
  function randomCoprime(n) {
    const bits = n.toString(2).length;
    const byteLength = Math.ceil(bits / 8);

    while (true) {
      const bytes = new Uint8Array(byteLength);
      root.crypto.getRandomValues(bytes);

      let r = BigInt('0x' + toHex(bytes)) % n;

      if (r > 1n && gcd(r, n) === 1n) {
        return r;
      }
    }
  }

  // Blind message
  async function blind(message, n, e) {
    const m = await messageToInt(message, n);
    const r = randomCoprime(n);

    const blinded =
      (m * modPow(r, e, n)) % n;

    return { blinded, r };
  }

  // Remove blinding factor
  function unblind(blindSignature, r, n) {
    return (
      blindSignature * modInverse(r, n)
    ) % n;
  }

  // Verify RSA signature
  async function verifySig(message, signature, n, e) {
    if (signature <= 0n || signature >= n) {
      return false;
    }

    const m = await messageToInt(message, n);

    return modPow(signature, e, n) === m;
  }


  // ---------------------------------------------------------
  // PUBLIC BLOCKCHAIN AUDIT
  // ---------------------------------------------------------

  const GENESIS_PREV = "0".repeat(64);

  function canonicalJSON(value) {
    // Match Python json.dumps(sort_keys=True,
    // separators=(",", ":"), ensure_ascii=True)
    function encode(v) {
      if (v === null) return "null";
      if (typeof v === "boolean") return String(v);

      if (typeof v === "number") {
        if (!Number.isFinite(v)) throw new Error("Invalid JSON number");
        return JSON.stringify(v);
      }

      if (typeof v === "string") {
        return JSON.stringify(v).replace(
          /[\u007f-\uffff]/g,
          ch => {
            const hex = ch.charCodeAt(0).toString(16).padStart(4, "0");
            return "\\u" + hex;
          }
        );
      }

      if (Array.isArray(v)) {
        return "[" + v.map(encode).join(",") + "]";
      }

      if (typeof v === "object") {
        return "{" + Object.keys(v).sort().map(
          k => encode(k) + ":" + encode(v[k])
        ).join(",") + "}";
      }

      throw new Error("Unsupported JSON value");
    }

    return encode(value);
  }

  async function transactionHash(type, data) {
    return sha256Hex(type + "|" + data);
  }

  async function merkleRoot(hashes) {
    if (!hashes.length) return sha256Hex("");

    let layer = hashes.slice();

    while (layer.length > 1) {
      if (layer.length % 2) {
        layer.push(layer[layer.length - 1]);
      }

      const next = [];

      for (let i = 0; i < layer.length; i += 2) {
        next.push(await sha256Hex(layer[i] + layer[i + 1]));
      }

      layer = next;
    }

    return layer[0];
  }

  async function blockHash(index, timestamp, prevHash, root, nonce) {
    return sha256Hex(
      index + "|" + timestamp + "|" + prevHash + "|" + root + "|" + nonce
    );
  }

  async function validateChain(chain, difficulty) {
    const errors = [];

    if (!Array.isArray(chain) || !chain.length) {
      return [{ block: 0, error: "chain is empty" }];
    }

    if (!Number.isInteger(difficulty) || difficulty < 0 || difficulty > 8) {
      return [{ block: 0, error: "invalid mining difficulty" }];
    }

    const prefix = "0".repeat(difficulty);

    for (let i = 0; i < chain.length; i++) {
      const b = chain[i];

      try {
        if (!b || typeof b !== "object") {
          throw new Error("malformed block");
        }

        if (b.index !== i) {
          errors.push({ block: i, error: "index out of sequence" });
        }

        const expectedPrev = i === 0 ? GENESIS_PREV : chain[i - 1].hash;

        if (b.prev_hash !== expectedPrev) {
          errors.push({
            block: i,
            error: "prev_hash does not match previous block"
          });
        }

        if (!Array.isArray(b.transactions)) {
          throw new Error("malformed transactions");
        }

        const hashes = [];

        for (const tx of b.transactions) {
          if (
            !tx ||
            typeof tx.type !== "string" ||
            typeof tx.data !== "string" ||
            typeof tx.hash !== "string"
          ) {
            throw new Error("malformed transaction");
          }

          const real = await transactionHash(tx.type, tx.data);

          if (real !== tx.hash) {
            errors.push({
              block: i,
              error: "transaction hash mismatch (data was altered)"
            });
          }

          hashes.push(real);
        }

        const root = await merkleRoot(hashes);

        if (root !== b.merkle_root) {
          errors.push({ block: i, error: "merkle root mismatch" });
        }

        const realHash = await blockHash(
          b.index,
          b.timestamp,
          b.prev_hash,
          b.merkle_root,
          b.nonce
        );

        if (realHash !== b.hash) {
          errors.push({ block: i, error: "block hash mismatch" });
        }

        if (
          typeof b.hash !== "string" ||
          !b.hash.startsWith(prefix)
        ) {
          errors.push({
            block: i,
            error: "proof-of-work requirement not met"
          });
        }

      } catch (error) {
        errors.push({
          block: i,
          error: error.message || "malformed block"
        });
      }
    }

    return errors;
  }

  async function replay(chain) {
    const rep = {
      config: null,
      counts: {},
      total: 0,
      status: "uninitialized",
      problems: []
    };

    const nullifiers = new Set();

    function problem(block, error) {
      rep.problems.push({ block, error });
    }

    for (const block of chain) {
      for (const tx of block.transactions) {
        try {
          const data = JSON.parse(tx.data);

          if (tx.type === "ELECTION_CONFIG") {
            if (rep.status !== "uninitialized" || block.index !== 0) {
              throw new Error("Election configuration must be first");
            }

            if (
              !data ||
              typeof data.election_id !== "string" ||
              !/^[0-9a-f]{16}$/.test(data.election_id) ||
              typeof data.title !== "string" ||
              data.title.length < 1 ||
              data.title.length > 100 ||
              !Array.isArray(data.candidates) ||
              data.candidates.length < 2 ||
              data.candidates.length > 20 ||
              !data.public_key ||
              typeof data.public_key.n !== "string" ||
              typeof data.public_key.e !== "string" ||
              !/^[0-9a-f]+$/.test(data.public_key.n) ||
              !/^[0-9a-f]+$/.test(data.public_key.e) ||
              !Number.isInteger(data.difficulty) ||
              data.difficulty < 0 ||
              data.difficulty > 8
            ) {
              throw new Error("Invalid election configuration");
            }

            const ids = new Set();

            for (const c of data.candidates) {
              if (
                !c ||
                typeof c.id !== "string" ||
                typeof c.name !== "string" ||
                c.name.length < 1 ||
                c.name.length > 60 ||
                ids.has(c.id)
              ) {
                throw new Error("Invalid or duplicate candidate");
              }

              ids.add(c.id);
              rep.counts[c.id] = 0;
            }

            rep.config = data;
            rep.status = "open";

          } else if (tx.type === "VOTE") {
            if (rep.status !== "open" || !rep.config) {
              throw new Error("Election is not open");
            }

            if (
              !data ||
              Object.keys(data).sort().join(",") !==
                "candidate_id,signature,token"
            ) {
              throw new Error("Malformed vote");
            }

            if (!Object.prototype.hasOwnProperty.call(
              rep.counts, data.candidate_id
            )) {
              throw new Error("Unknown candidate");
            }

            if (!/^[0-9a-f]{64}$/.test(data.token)) {
              throw new Error("Invalid voting token");
            }

            if (!/^[0-9a-f]{1,1100}$/.test(data.signature)) {
              throw new Error("Invalid signature format");
            }

            const n = hexBig(rep.config.public_key.n);
            const e = hexBig(rep.config.public_key.e);
            const signature = hexBig(data.signature);

            const message = voteMessage(
              rep.config.election_id,
              data.token
            );

            if (!await verifySig(message, signature, n, e)) {
              throw new Error("Invalid registrar signature");
            }

            const nullifier = await sha256Hex(
              "nullifier|" +
              rep.config.election_id +
              "|" +
              data.token
            );

            if (nullifiers.has(nullifier)) {
              throw new Error("Duplicate vote detected");
            }

            nullifiers.add(nullifier);
            rep.counts[data.candidate_id]++;
            rep.total++;

          } else if (tx.type === "ELECTION_CLOSE") {
            if (rep.status !== "open") {
              throw new Error("Election cannot be closed");
            }

            rep.status = "closed";

          } else {
            throw new Error("Unknown transaction type: " + tx.type);
          }

        } catch (error) {
          problem(
            block.index,
            error.message || "Invalid transaction"
          );
        }
      }
    }

    return rep;
  }

  // Export library
  // const VoteLib = {
  //   toHex,
  //   bigHex,
  //   hexBig,
  //   sha256,
  //   sha256Hex,
  //   modPow,
  //   gcd,
  //   modInverse,
  //   newToken,
  //   voteMessage,
  //   blind,
  //   unblind,
  //   verifySig
  // };
  const VoteLib = {
    toHex,
    bigHex,
    hexBig,
    sha256,
    sha256Hex,
    modPow,
    gcd,
    modInverse,
    newToken,
    voteMessage,
    blind,
    unblind,
    verifySig,
    canonicalJSON,
    transactionHash,
    merkleRoot,
    blockHash,
    validateChain,
    replay
  };

  root.VoteLib = VoteLib;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = VoteLib;
  }

})(typeof globalThis !== 'undefined' ? globalThis : window);
