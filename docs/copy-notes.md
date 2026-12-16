# Copy notes

Why user-facing lines in this repo read the way they do.

## README bullet for the password generator (0.7.0, 2026-12-16)

Meanings considered:
1. A strong password can be made right where it is typed. (kept)
2. Sites have odd rules (no symbols, a length cap, a PIN), and the generator follows them. (kept, leads)
3. The strength is visible, in bits. (kept, last)
4. Values come from the OS secure random source. (dropped here: in the security section and the changelog)

Headline variants: Strong passwords on demand / Make a password where you need it / Your rules, a strong password / A generator that fits any site's rules / New password in one click / Passwords made to the site's rules / Generate, don't invent / Strong passwords, your format / Pick the length and the characters / A new password, made to the site's rules.

Winner: "A new password, made to the site's rules." It names the result and the reason to use it (rules differ per site); "on demand" and "in one click" say nothing a button does not.

Body variants:
- A: "Generate, next to the password field, makes random characters, a passphrase of words, a PIN or a key. You set the length and the characters, can leave out look-alikes, and see the strength in bits." (chosen: says where the button is and lists the four kinds)
- B: "One click fills the field with random characters, words, a PIN or a key. Length, character sets and symbols are yours to set; the strength is shown in bits." (vaguer about where)

## README bullet for RSA key pairs (0.8.0, 2026-12-16)

Meanings considered:
1. An RSA pair can be made without the terminal and openssl flags. (kept, leads)
2. The private key goes straight into the encrypted item, not into a loose .pem file on disk. (kept: the real safety gain)
3. The public key is ready to paste into an exchange or authorized_keys, as PEM or OpenSSH. (kept, last)
4. Sizes 2048, 4096, 8192. (kept as a fact in the body)
5. AWS-LC does the math, keys work with OpenSSL and ssh-keygen. (dropped here: in keybook-core's README and the changelog)

Headline variants: Your own RSA keys / RSA key pairs, made and kept in one place / A key pair for an exchange API in one click / RSA keys without the terminal / Make an RSA key where you keep it / The private key never leaves the vault / RSA 2048, 4096 or 8192 / Keys for APIs and SSH / A key pair, private half locked / An RSA key pair without openssl / Generate the key and store it in one step.

Winner: "An RSA key pair without openssl." It names the thing and what it replaces, for the reader who would otherwise run openssl. "Never leaves the vault" overclaims (the user copies the key out to use it); "in one click" says nothing a button does not.

Body variants:
- A: "Generate also makes RSA pairs of 2048, 4096 or 8192 bits. The private key goes straight into the item, encrypted with the rest, instead of a file on disk. The public key is ready to copy as PEM or as an OpenSSH line." (chosen: carries meanings 2 to 4 in three short sentences)
- B: "The Key kind can be an RSA pair: 2048, 4096 or 8192 bits, private key in the password field, public key in its own field." (describes the form, not the gain)
- C: "Make an RSA pair for an exchange API or SSH next to the password field; the private key is stored encrypted, the public key is one Copy away." (names uses the reader may not have)
