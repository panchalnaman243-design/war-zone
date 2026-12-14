# Data safety form & age rating - answers for the current build

## Google Play - Data safety
| Question | Answer |
|----------|--------|
| Does your app collect or share any of the required user data types? | **No** |
| Is all of the user data collected by your app encrypted in transit? | n/a (nothing is transmitted) |
| Do you provide a way for users to request that their data be deleted? | n/a - data is only on-device; uninstall deletes it |
| Ads | **No ads** |
| In-app purchases | **No** |
| Target audience | **13+** (or 18+ if you want the most conservative rating). Not "children". |
| Permissions in the manifest | `INTERNET` (added by the Capacitor template, unused today) and `VIBRATE` (Haptics plugin) |

If you later enable multiplayer: **Data safety changes** (Player ID, gameplay data sent to your server) - update the form and policy first.

## IARC content rating (Play) - suggested answers
- Violence: **Yes** - fantasy/cartoon violence against zombies, blood shown. No realistic violence against humans; no torture.
- Sexuality / nudity: No. Language: No. Controlled substances: No. Gambling: No (no real-money or chance mechanics).
- User-generated content / user interaction: No (multiplayer disabled).
- Shares location: No. Digital purchases: No.
Expected result: **Teen (ESRB) / PEGI 12-16 / USK 12-16**.

## Apple age rating
Cartoon or Fantasy Violence: Frequent/Intense. Realistic Violence: Infrequent/Mild. Blood/gore: Infrequent/Mild (or as Apple's current form words it).
Expected: **12+**. Do NOT tick "Made for Kids".

## Export compliance (Apple asks on every upload)
The app uses only standard HTTPS/OS crypto (SHA-256 for local password hashes) -> "Uses standard encryption, exempt". Add
`ITSAppUsesNonExemptEncryption = NO` to `Info.plist` to skip the prompt.
