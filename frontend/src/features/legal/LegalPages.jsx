import { Link } from 'react-router';
import { LEGAL_LAST_UPDATED, LEGAL_OPERATOR, SUPPORT_EMAIL } from '@/lib/constants';

function LegalPage({ title, children }) {
  return (
    <article className="mx-auto w-full min-w-0 max-w-[46rem] px-4 pb-16 pt-10">
      <title>{`${title} · WellStreak`}</title>
      <header className="mb-8 border-b border-border pb-6">
        <h1 className="text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">{title}</h1>
        <p className="mt-2 text-sm text-subtle">Last updated {LEGAL_LAST_UPDATED}</p>
      </header>
      <div className="min-w-0 space-y-4 text-[15px] leading-7 text-pretty text-muted-foreground [&_a]:font-medium [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4 [&_h2]:mt-8 [&_h2:first-child]:mt-0 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-foreground [&_li]:min-w-0 [&_li]:pl-1 [&_strong]:font-semibold [&_strong]:text-foreground [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
        {children}
      </div>
    </article>
  );
}

const Contact = () => (
  <>
    <strong>{SUPPORT_EMAIL}</strong> (see <Link to="/contact">Contact</Link>)
  </>
);

export function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <p>
        WellStreak (“we”, “us”) helps people track their fitness and connect with gyms, trainers and nutritionists. It is operated by {LEGAL_OPERATOR} in India.
        This policy explains what we collect, why, who can see it, and the choices you have.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li>
          <strong>Account details:</strong> your name, email address and password. Passwords are stored only as a one-way bcrypt hash; we cannot read them.
        </li>
        <li>
          <strong>Google sign-in (optional):</strong> if you continue with Google, we receive your name, email address and Google account ID. We never receive
          your Google password, contacts or other Google data.
        </li>
        <li>
          <strong>Profile and fitness data you add:</strong> details such as date of birth, height, weight, goals, workouts, meals, body measurements and
          progress photos or images you upload. Some of this is health-related information, which we treat as sensitive.
        </li>
        <li>
          <strong>Professional and gym details:</strong> if you add a trainer, nutritionist or gym-owner role, the information you submit for verification and
          your public listing (bio, qualifications, prices, address, photos).
        </li>
        <li>
          <strong>Activity on the platform:</strong> memberships, check-ins, bookings, connection requests and the data-sharing permissions you grant.
        </li>
        <li>
          <strong>Security information:</strong> for each sign-in session, the browser type and time; IP addresses in security and audit logs.
        </li>
      </ul>
      <p>We do not use advertising or third-party tracking tools, and we never sell or rent your data.</p>

      <h2>Why we use it</h2>
      <ul>
        <li>To run the service: show your dashboard, calculate trends, manage memberships, bookings and check-ins.</li>
        <li>To share data with professionals only when you allow it, limited to the scopes you choose.</li>
        <li>To send emails you need, such as verification, password resets, booking updates and security notices. You can turn optional notifications off in your profile.</li>
        <li>To keep the platform safe: verifying professionals and gyms, limiting repeated attempts and investigating abuse.</li>
      </ul>

      <h2>Who can see your information</h2>
      <ul>
        <li>
          <strong>Professionals you connect with</strong> see your name and only the data scopes you approve (for example workouts or weight). You can revoke
          access at any time and it stops immediately.
        </li>
        <li>
          <strong>Gyms you join</strong> see your name, membership and check-in history for that gym.
        </li>
        <li>
          <strong>Our administrators</strong> can see account details (name, email, roles, status) and verification submissions to keep the service secure.
          They cannot see your workouts, meals, measurements or other health logs, and never see passwords or sign-in tokens. Their actions are recorded in an
          audit log.
        </li>
        <li>
          <strong>Service providers</strong> that run the service for us under their own security commitments: Vercel (hosting), MongoDB Atlas (database),
          Cloudinary (image storage), Brevo or Resend (email delivery) and, only if you choose it, Google (sign-in). These providers may store data outside
          India.
        </li>
        <li>We will disclose information if Indian law requires it, for example in response to a valid legal order.</li>
      </ul>

      <h2>Cookies and storage on your device</h2>
      <p>
        We use only cookies needed for the service to work: a secure, httpOnly session cookie that keeps you signed in, and a short-lived cookie during Google
        sign-in. Your browser also stores your theme and last-used role. We do not use advertising or analytics cookies.
      </p>

      <h2>How long we keep it</h2>
      <ul>
        <li>Your data is kept while your account is open.</li>
        <li>Sign-in sessions last at most 7 days without activity. Password-reset and verification links expire after a short time and work once.</li>
        <li>
          When you request deletion, your account is closed immediately and, after a 30-day grace period, your health logs, profile, notifications and plans
          are erased and your account is anonymised. Records that others rely on, such as completed bookings or gym attendance, remain without your name.
        </li>
        <li>Security and audit logs are kept to protect accounts and investigate abuse.</li>
      </ul>

      <h2>Your choices and rights</h2>
      <ul>
        <li>
          <strong>Access and portability:</strong> download a copy of your data from <em>Account &amp; settings → Privacy</em>.
        </li>
        <li>
          <strong>Correction:</strong> update your profile and preferences in the app, or contact us.
        </li>
        <li>
          <strong>Withdrawing consent:</strong> revoke a professional&apos;s access from <em>Connections</em> at any time.
        </li>
        <li>
          <strong>Deletion:</strong> request deletion from <em>Account &amp; settings</em>.
        </li>
        <li>
          <strong>Questions or complaints:</strong> under India&apos;s Digital Personal Data Protection Act, 2023 you may ask about or object to how your data
          is handled. Write to us and we will respond within 30 days. If you are not satisfied, you may complain to the Data Protection Board of India.
        </li>
      </ul>

      <h2>Security</h2>
      <p>
        Connections use HTTPS, passwords are hashed, sessions can be ended from <em>Account &amp; settings → Security</em>, and every request is authorised on our servers.
        No system is perfectly secure; if we learn of a breach that affects you, we will tell you and the authorities as the law requires.
      </p>

      <h2>Children</h2>
      <p>
        WellStreak is meant for people aged 18 and over. We do not knowingly collect data from children; if you believe a child has an account, contact us and
        we will delete it.
      </p>

      <h2>Changes to this policy</h2>
      <p>If we make important changes, we will update the date above and let you know by email or in the app before they take effect.</p>

      <h2>Contact</h2>
      <p>
        Grievance contact: {LEGAL_OPERATOR}, <Contact />.
      </p>
      <p>
        See also our <Link to="/terms">Terms of Use</Link>.
      </p>
    </LegalPage>
  );
}

export function TermsPage() {
  return (
    <LegalPage title="Terms of Use">
      <p>
        These terms apply when you use WellStreak, operated by {LEGAL_OPERATOR} in India. By creating an account or using the service, you agree to them. If you
        don&apos;t agree, please don&apos;t use WellStreak.
      </p>

      <h2>What WellStreak is</h2>
      <p>
        WellStreak is a tool for tracking fitness and nutrition and for connecting members with gyms, trainers and nutritionists. It is{' '}
        <strong>not a medical service</strong>. Nothing in the app is medical advice, diagnosis or treatment. Consult a qualified doctor before starting a new
        exercise or diet programme, especially if you have a health condition, and stop exercising if you feel pain, dizziness or shortness of breath.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>You must be at least 18 years old and give accurate information.</li>
        <li>Keep your password private. You are responsible for activity on your account.</li>
        <li>
          Tell us straight away at <Contact /> if you think someone else has accessed your account.
        </li>
      </ul>

      <h2>Professionals and gyms</h2>
      <ul>
        <li>If you offer services as a trainer, nutritionist or gym owner, the information you submit must be truthful and your qualifications genuine.</li>
        <li>Verification confirms that we reviewed your submission; it is not an endorsement or a guarantee of your services.</li>
        <li>
          Use members&apos; data only for the purpose they shared it, only within the scopes they granted, and stop using it when access is revoked.
        </li>
        <li>You are solely responsible for the advice and services you provide, and for complying with laws that apply to your profession.</li>
      </ul>

      <h2>Payments between users</h2>
      <p>
        Prices for memberships and sessions are set by gyms and professionals. WellStreak does not process payments; arrangements, refunds and disputes are
        between you and the provider.
      </p>

      <h2>Acceptable use</h2>
      <p>You agree not to:</p>
      <ul>
        <li>impersonate anyone or submit false credentials or listings;</li>
        <li>upload anything illegal, abusive, sexually explicit, or that you don&apos;t have the right to share;</li>
        <li>harass, spam or mislead other users;</li>
        <li>try to access other people&apos;s accounts or data, probe or disrupt the service, or get around its security or limits.</li>
      </ul>
      <p>You can report a profile or gym from its page. We may suspend or close accounts that break these rules or put other users at risk.</p>

      <h2>Your content</h2>
      <p>
        You keep ownership of what you add. You allow us to store it and show it to the people you choose to share it with, so the service can work. Public
        listings for gyms and professionals are visible to all signed-in users.
      </p>

      <h2>Availability and changes</h2>
      <p>
        We work to keep WellStreak available and accurate, but it is provided “as is”, without guarantees that it will always be available or free of errors. We
        may change or stop features; for important changes we will give notice where we reasonably can. Export your data regularly if it matters to you.
      </p>

      <h2>Liability</h2>
      <p>
        To the extent the law allows, we are not liable for injuries or health outcomes arising from exercise, diet or advice from other users, for indirect
        losses, or for events beyond our reasonable control. Nothing in these terms limits rights you have under Indian consumer law.
      </p>

      <h2>Ending your use</h2>
      <p>
        You can deactivate your account or request deletion at any time from <em>Account &amp; settings</em>. What happens to your data is explained in our{' '}
        <Link to="/privacy">Privacy Policy</Link>.
      </p>

      <h2>Governing law</h2>
      <p>These terms are governed by the laws of India, and courts in India have jurisdiction over disputes.</p>

      <h2>Contact</h2>
      <p>Questions about these terms: <Contact />.</p>
    </LegalPage>
  );
}
