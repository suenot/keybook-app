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
