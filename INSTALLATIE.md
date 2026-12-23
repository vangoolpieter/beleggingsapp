# Kraak de kluis – zo zet je de app klaar

Dit doe je één keer. Daarna werkt de app op iPhone en Android via één link.

## 1. De database klaarzetten (Supabase)

1. Ga naar [supabase.com](https://supabase.com) en open je project.
2. Klik links op **SQL Editor** en daarna op **New query**.
3. Open het bestand [`supabase/schema.sql`](supabase/schema.sql) hier op GitHub, klik rechtsboven op het kopieericoon, en plak alles in het lege venster.
4. Klik op **Run**. Onderaan moet *Success* staan.

## 2. Nieuwe accounts afsluiten voor vreemden

Klik links op **Authentication** › **Sign In / Providers** en zet **Allow new users to sign up** uit.
Zo kan niemand anders zelf een account maken; jij maakt ze aan.

## 3. Een account per speler maken

Per speler (jezelf, dochter, zoon, mama):

1. **Authentication** › **Users** › **Add user** › **Create new user**.
2. Vul een e-mailadres en een wachtwoord in.
3. Vink **Auto Confirm User** aan, zodat er geen bevestigingsmail nodig is.
4. Klik op **Create user**.

## 4. Jezelf beheerder maken

Ga terug naar de **SQL Editor**, plak deze regel, vervang het e-mailadres door het jouwe en klik op **Run**:

```sql
update public.profielen set rol = 'beheerder'
where id = (select id from auth.users where email = 'jouw@email.be');
```

In de app vind je daarna onder **Ik** de knop **Beheer**. Daar geef je elke speler een naam die jij herkent en kies je *basis* of *verdieping*.

## 5. De app online zetten (GitHub Pages)

1. Op GitHub: open de repository **beleggingsapp** › **Settings** › **Pages**.
2. Bij **Build and deployment** › **Source**: kies **Deploy from a branch**.
3. Bij **Branch**: kies **gh-pages** en **/ (root)**, en klik op **Save**.
4. Na een paar minuten staat de app op: **https://vangoolpieter.github.io/beleggingsapp/**

## 6. Op de telefoon zetten

- **iPhone:** open de link in **Safari** › tik op **Deel** › **Zet op beginscherm**.
- **Android:** open de link in **Chrome** › drie puntjes › **App installeren** of **Toevoegen aan startscherm**.

Log in met het e-mailadres en wachtwoord van die speler. Dat hoeft maar één keer per toestel.

## Goed om te weten

- Elke push naar de branch `check-accounts` werkt de app vanzelf bij (workflow *App publiceren*). Nieuwe zinnen van de begeleider worden dan ook ingesproken.
- Geheime sleutels staan alleen in GitHub › Settings › Secrets. In de app zelf staat enkel de openbare *publishable key*.
- Een gratis Supabase-project valt stil na een week zonder gebruik. Zolang er gespeeld wordt, gebeurt dat niet; de dagelijkse koersjob die later komt, houdt het project ook actief.
