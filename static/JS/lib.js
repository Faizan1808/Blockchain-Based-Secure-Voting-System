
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

  // Export library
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
    verifySig
  };

  root.VoteLib = VoteLib;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = VoteLib;
  }

})(typeof globalThis !== 'undefined' ? globalThis : window);
