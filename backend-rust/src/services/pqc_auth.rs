use aes_gcm::aead::{Aead, KeyInit as AeadKeyInit};
use aes_gcm::{Aes256Gcm, Nonce};
use base64::Engine as _;
use base64::engine::general_purpose::{STANDARD as BASE64, URL_SAFE_NO_PAD as BASE64_URL};
use laravel::model::create;
use laravel::time::Timestamp;
use ml_dsa::{
    EncodedSignature, EncodedVerifyingKey, Keypair, MlDsa65, Seed, Signature, Signer, SigningKey, Verifier,
    VerifyingKey,
};
use rand::RngExt;
use sha2::{Digest, Sha256};
use totp_rs::{Algorithm, Builder};

use crate::models::{PersonalAccessToken, PqcSigningKey, Usuario};

pub struct IssuedToken {
    pub plain_token: String,
    pub record: PersonalAccessToken,
}

pub struct VerifiedToken {
    pub usuario: Usuario,
    pub token: PersonalAccessToken,
}

fn app_aes_key() -> laravel::Result<[u8; 32]> {
    let config = laravel::config();
    let raw_key = config
        .app
        .key
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| laravel::Error::msg("APP_KEY is required for PQC and secret encryption"))?;
    let digest = Sha256::digest(raw_key.as_bytes());
    let mut key = [0u8; 32];
    key.copy_from_slice(&digest);
    Ok(key)
}

pub fn encrypt_secret(plaintext: &[u8]) -> laravel::Result<String> {
    let key = app_aes_key()?;
    let cipher =
        Aes256Gcm::new_from_slice(&key).map_err(|_| laravel::Error::msg("Failed to initialize AES-256-GCM"))?;

    let mut nonce_bytes = [0u8; 12];
    rand::rng().fill(&mut nonce_bytes);
    let nonce = Nonce::try_from(nonce_bytes.as_slice()).map_err(|_| laravel::Error::msg("Invalid AES-GCM nonce"))?;

    let ciphertext = cipher
        .encrypt(&nonce, plaintext)
        .map_err(|_| laravel::Error::msg("AES-256-GCM encryption failed"))?;

    let mut combined = Vec::with_capacity(12 + ciphertext.len());
    combined.extend_from_slice(&nonce_bytes);
    combined.extend_from_slice(&ciphertext);

    Ok(BASE64.encode(combined))
}

pub fn decrypt_secret(encoded: &str) -> laravel::Result<Vec<u8>> {
    let combined = BASE64
        .decode(encoded)
        .map_err(|_| laravel::Error::msg("Invalid encrypted payload"))?;
    if combined.len() <= 12 {
        return Err(laravel::Error::msg("Corrupted encrypted payload"));
    }

    let (nonce_bytes, ciphertext) = combined.split_at(12);
    let key = app_aes_key()?;
    let cipher =
        Aes256Gcm::new_from_slice(&key).map_err(|_| laravel::Error::msg("Failed to initialize AES-256-GCM"))?;
    let nonce = Nonce::try_from(nonce_bytes).map_err(|_| laravel::Error::msg("Invalid AES-GCM nonce"))?;

    cipher
        .decrypt(&nonce, ciphertext)
        .map_err(|_| laravel::Error::msg("AES-256-GCM decryption failed"))
}

pub fn sha256_hex(input: &str) -> String {
    hex::encode(Sha256::digest(input.as_bytes()))
}

pub async fn ensure_active_pqc_key() -> laravel::Result<(String, SigningKey<MlDsa65>)> {
    if let Some(existing) = PqcSigningKey::query()
        .filter(PqcSigningKey::active.eq(true))
        .order_by(PqcSigningKey::id.desc())
        .first()
        .await?
    {
        let seed_bytes = decrypt_secret(&existing.signing_key_enc)?;
        let seed =
            Seed::try_from(seed_bytes.as_slice()).map_err(|_| laravel::Error::msg("Invalid stored ML-DSA-65 seed"))?;
        let sk = SigningKey::<MlDsa65>::from_seed(&seed);
        return Ok((existing.key_id, sk));
    }

    let mut seed_bytes = [0u8; 32];
    rand::rng().fill(&mut seed_bytes);
    let seed = Seed::from(seed_bytes);
    let sk = SigningKey::<MlDsa65>::from_seed(&seed);
    let vk = sk.verifying_key();
    let vk_b64 = BASE64.encode(vk.encode().as_slice());
    let sk_enc = encrypt_secret(&seed_bytes)?;

    let mut id_bytes = [0u8; 12];
    rand::rng().fill(&mut id_bytes);
    let key_id = format!("mldsa65_{}", hex::encode(id_bytes));

    create!(PqcSigningKey {
        key_id: key_id.clone(),
        algorithm: "ML-DSA-65",
        verifying_key_b64: vk_b64,
        signing_key_enc: sk_enc,
        active: true,
    })
    .await?;

    Ok((key_id, sk))
}

fn canonical_token_payload(
    token_hash: &str,
    id_usuario: i64,
    abilities: &str,
    expires_at: Option<Timestamp>,
) -> String {
    let exp = expires_at.map(|t| t.as_second().to_string()).unwrap_or_default();
    format!("{token_hash}|{id_usuario}|{abilities}|{exp}")
}

pub async fn issue_pqc_token(
    id_usuario: i64,
    name: &str,
    abilities: Vec<&str>,
    expires_at: Option<Timestamp>,
) -> laravel::Result<IssuedToken> {
    let mut raw = [0u8; 32];
    rand::rng().fill(&mut raw);
    let plain_token = format!("tpqc_{}", BASE64_URL.encode(raw));
    let token_hash = sha256_hex(&plain_token);

    let abilities_json =
        serde_json::to_string(&abilities).map_err(|_| laravel::Error::msg("Failed to serialize abilities"))?;

    let (key_id, sk) = ensure_active_pqc_key().await?;
    let payload = canonical_token_payload(&token_hash, id_usuario, &abilities_json, expires_at);
    let sig: Signature<MlDsa65> = sk.sign(payload.as_bytes());
    let pqc_signature = BASE64.encode(sig.encode().as_slice());

    let record = create!(PersonalAccessToken {
        id_usuario: id_usuario,
        name: name,
        token_hash: token_hash,
        abilities: Some(abilities_json),
        key_id: Some(key_id),
        pqc_signature: Some(pqc_signature),
        last_used_at: Some(laravel::now()),
        expires_at: expires_at,
    })
    .await?;

    Ok(IssuedToken { plain_token, record })
}

pub async fn verify_pqc_token(plain_token: &str) -> laravel::Result<Option<VerifiedToken>> {
    let token_hash = sha256_hex(plain_token);

    let Some(token) = PersonalAccessToken::query()
        .filter(PersonalAccessToken::token_hash.eq(&token_hash))
        .first()
        .await?
    else {
        return Ok(None);
    };

    if let Some(exp) = token.expires_at
        && exp < laravel::now().into()
    {
        return Ok(None);
    }

    let Some(key_id) = token.key_id.as_deref() else {
        return Ok(None);
    };
    let Some(sig_b64) = token.pqc_signature.as_deref() else {
        return Ok(None);
    };

    let Some(key_row) = PqcSigningKey::query()
        .filter(PqcSigningKey::key_id.eq(key_id))
        .first()
        .await?
    else {
        return Ok(None);
    };

    let vk_bytes = BASE64
        .decode(&key_row.verifying_key_b64)
        .map_err(|_| laravel::Error::msg("Invalid stored ML-DSA-65 verifying key"))?;
    let vk_encoded = EncodedVerifyingKey::<MlDsa65>::try_from(vk_bytes.as_slice())
        .map_err(|_| laravel::Error::msg("Invalid ML-DSA-65 verifying key length"))?;
    let vk = VerifyingKey::<MlDsa65>::decode(&vk_encoded);

    let sig_bytes = match BASE64.decode(sig_b64) {
        Ok(b) => b,
        Err(_) => return Ok(None),
    };
    let Ok(sig_encoded) = EncodedSignature::<MlDsa65>::try_from(sig_bytes.as_slice()) else {
        return Ok(None);
    };
    let Some(sig) = Signature::<MlDsa65>::decode(&sig_encoded) else {
        return Ok(None);
    };

    let abilities_str = token.abilities.as_deref().unwrap_or("[]");
    let payload = canonical_token_payload(&token.token_hash, token.id_usuario, abilities_str, token.expires_at);
    if vk.verify(payload.as_bytes(), &sig).is_err() {
        return Ok(None);
    }

    let Some(usuario) = Usuario::find(token.id_usuario).await? else {
        return Ok(None);
    };

    Ok(Some(VerifiedToken { usuario, token }))
}

pub fn token_has_ability(token: &PersonalAccessToken, required: &str) -> bool {
    let Some(raw) = token.abilities.as_deref() else {
        return false;
    };
    let Ok(list) = serde_json::from_str::<Vec<String>>(raw) else {
        return false;
    };
    list.iter().any(|a| a == "*" || a == required)
}

pub fn sign_device_binding(id_usuario: i64, device_token_hash: &str, sk: &SigningKey<MlDsa65>) -> String {
    let payload = format!("device|{id_usuario}|{device_token_hash}");
    let sig: Signature<MlDsa65> = sk.sign(payload.as_bytes());
    BASE64.encode(sig.encode().as_slice())
}

pub fn generate_totp_secret_b32() -> String {
    let mut secret = [0u8; 20];
    rand::rng().fill(&mut secret);
    base32_encode(&secret)
}

pub fn verify_totp_code(secret_b32: &str, code: &str) -> bool {
    let Ok(secret_bytes) = base32_decode(secret_b32) else {
        return false;
    };
    let Ok(totp) = Builder::new()
        .with_algorithm(Algorithm::SHA1)
        .with_secret(secret_bytes)
        .build()
    else {
        return false;
    };
    totp.check_current(code).is_some()
}

fn base32_encode(data: &[u8]) -> String {
    const ALPHABET: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    let mut out = String::new();
    let mut buffer: u32 = 0;
    let mut bits = 0;
    for &b in data {
        buffer = (buffer << 8) | u32::from(b);
        bits += 8;
        while bits >= 5 {
            bits -= 5;
            out.push(ALPHABET[((buffer >> bits) & 0x1F) as usize] as char);
        }
    }
    if bits > 0 {
        out.push(ALPHABET[((buffer << (5 - bits)) & 0x1F) as usize] as char);
    }
    out
}

fn base32_decode(input: &str) -> Result<Vec<u8>, ()> {
    let mut out = Vec::new();
    let mut buffer: u32 = 0;
    let mut bits = 0;
    for ch in input.trim().bytes() {
        let val = match ch {
            b'A'..=b'Z' => ch - b'A',
            b'a'..=b'z' => ch - b'a',
            b'2'..=b'7' => ch - b'2' + 26,
            b'=' | b' ' => continue,
            _ => return Err(()),
        };
        buffer = (buffer << 5) | u32::from(val);
        bits += 5;
        if bits >= 8 {
            bits -= 8;
            out.push(((buffer >> bits) & 0xFF) as u8);
        }
    }
    Ok(out)
}
