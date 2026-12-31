import type { Metadata } from "next";
import Link from "next/link";
import { LegalPageLayout } from "@/components/legal-page-layout";
import { marketingMetadata } from "@/lib/seo";

export const metadata: Metadata = marketingMetadata({
  title: "Privacy Policy",
  description:
    "How YPN Inc. collects, uses, shares and protects information on ypnus.com and the YPN USA platform, your privacy rights, and text message preferences.",
  path: "/privacy-policy",
});

const LAST_UPDATED = "December 31, 2026";

export default function PrivacyPolicyPage() {
  return (
    <LegalPageLayout
      title="Privacy Policy"
      lastUpdated={LAST_UPDATED}
      intro={
        <>
          This Privacy Policy explains how YPN Inc. (&ldquo;YPN,&rdquo; &ldquo;YPN USA,&rdquo;
          &ldquo;we,&rdquo; &ldquo;us,&rdquo; or &ldquo;our&rdquo;) collects, uses, discloses, and
          protects information in connection with <strong>ypnus.com</strong> and the YPN USA
          platform that runs on it. It applies to loan
          officers who subscribe to the YPN USA platform (&ldquo;Subscribers&rdquo;) and to
          consumers who interact with a Subscriber&rsquo;s territory page, ZIP code availability
          checker, AI intake assistant, equity snapshot tool, or phone line (&ldquo;Visitors&rdquo;
          or &ldquo;Borrowers&rdquo;).
        </>
      }
    >
      <h2>1. Who we are</h2>
      <p>
        YPN Inc. operates YPN USA, a mortgage growth platform that lets licensed loan officers
        claim exclusive ZIP-code territories and capture local borrower interest through AI-guided
        intake. <strong>YPN Inc. is not a mortgage lender and does not make credit decisions.</strong>{" "}
        Nothing on this platform is a commitment to lend. Loan origination, underwriting, and
        credit decisions are made exclusively by the licensed Subscriber (loan officer) and their
        sponsoring lender.
      </p>

      <h2>2. Information we collect</h2>
      <h3>2.1 Information Subscribers provide</h3>
      <ul>
        <li>Account details: name, business email, phone, NMLS ID, and billing address.</li>
        <li>Billing information, processed directly by our payment processor, Stripe (see Section 5).</li>
        <li>Territory selections, plan tier, and platform configuration and usage data.</li>
        <li>
          Past-client lists and open house details a Subscriber chooses to add: for example, a past
          client&rsquo;s name, contact details, property address and loan details. We use them only
          to provide the tool to that Subscriber. The Subscriber is responsible for having the right
          to add them.
        </li>
      </ul>
      <h3>2.2 Information Visitors and Borrowers provide</h3>
      <ul>
        <li>ZIP code entered into the territory-availability checker.</li>
        <li>
          Contact and qualification details submitted through the AI intake assistant, the equity
          snapshot tool, demo requests, or a phone call routed through the platform &mdash; for
          example, name, phone number, email, property address, and general financing goals.
        </li>
        <li>
          When you agree to be contacted, a record of that agreement: the wording you were shown,
          the date and time, and the IP address you used.
        </li>
        <li>Content of chat messages exchanged with the AI assistant.</li>
        <li>
          Call metadata (time, duration, routing outcome) and, where applicable and disclosed at
          the start of the call, call recordings, for the phone-intake feature.
        </li>
      </ul>
      <h3>2.3 Information collected automatically</h3>
      <p>
        We use a first-party session cookie to keep you signed in. We also use analytics tools,
        Google Analytics and Microsoft Clarity, to understand how visitors use the site and improve
        it. Clarity may record how you interact with pages (for example, clicks, scrolling, and
        navigation). These tools set cookies and receive device and usage information such as IP
        address, browser type, and pages viewed.
      </p>
      <p>
        If you reach us from a Google ad, we keep that ad&rsquo;s click ID in a first-party cookie
        for up to 90 days, and Google Ads sets its own cookies. When you create a loan officer
        account or buy a plan, we tell Google Ads that it happened, its value, and a scrambled
        (hashed) form of your email address, so we can measure which ads work. We turn off ad
        personalization for this data. We do not run Google Ads tags on loan officers&rsquo;
        borrower pages, and we do not send borrower inquiries to Google Ads. If your browser sends a
        Global Privacy Control signal, we do not do any of this.
      </p>

      <h3 id="google-account-data">2.4 Google account and Google Calendar data</h3>
      <p>
        <strong>Signing in with Google.</strong> If you choose &ldquo;Continue with Google,&rdquo; we
        ask Google for your email address and basic profile. We use your email address to sign you
        in to your account.
      </p>
      <p>
        <strong>Connecting Google Calendar.</strong> A Subscriber can choose to connect a Google
        Calendar. If you do:
      </p>
      <ul>
        <li>
          <strong>What we access:</strong> when you are busy or free, and your calendar&rsquo;s time
          zone. We do not read the titles, guests, or details of your other events.
        </li>
        <li>
          <strong>What we add:</strong> an event for each appointment a Borrower books with you, with
          a Google Meet link. Google sends the Borrower the invitation. If the appointment is
          cancelled, we delete that event.
        </li>
        <li>
          <strong>What we store:</strong> an encrypted access key from Google, your time zone, and the
          details of appointments booked through the platform. We do not store your busy times.
        </li>
        <li>
          <strong>What we share:</strong> only your open appointment times, with Borrowers who want to
          book and with the AI service provider that writes our assistant&rsquo;s replies.
        </li>
      </ul>
      <p>
        We do not sell Google Calendar data, use it for advertising, or use it to train AI models. You
        can disconnect at any time on your appointments page, which deletes the access key we hold. You
        can also remove our access in your{" "}
        <a href="https://myaccount.google.com/connections" rel="noopener noreferrer">Google Account settings</a>.
      </p>
      <p>
        Our use of information received from Google APIs follows the{" "}
        <a href="https://developers.google.com/terms/api-services-user-data-policy" rel="noopener noreferrer">
          Google API Services User Data Policy
        </a>
        , including its Limited Use requirements.
      </p>

      <h2>3. How we use information</h2>
      <ul>
        <li>To operate the platform: authenticate Subscribers, enforce territory exclusivity, and process billing.</li>
        <li>To route a Borrower&rsquo;s inquiry to the Subscriber who holds that ZIP code territory.</li>
        <li>To operate the AI intake assistant, qualify inquiries, and schedule appointments.</li>
        <li>To send transactional communications (account, billing, appointment, and support messages).</li>
        <li>To monitor, secure, and improve the platform, and to comply with legal obligations.</li>
      </ul>

      <h2>4. Automated and AI-assisted communications</h2>
      <p>
        Some Borrower-facing interactions (chat replies, qualification questions, and call
        handling) are generated or assisted by automated systems. Automated outputs may be
        inaccurate or incomplete and are not financial, legal, or credit advice. A Subscriber (a
        licensed human loan officer) is responsible for any credit-related communication sent to a
        Borrower and for reviewing automated content before it is relied upon.
      </p>
      <p>
        Chat conversations and phone calls with our AI assistants are processed by our AI service
        providers (such as Google and Anthropic) to generate responses, and transcripts are stored so we can
        route your inquiry, respond, and maintain service quality. By using the chat or phone
        assistant, you consent to this recording and processing. Please do not share sensitive
        information such as Social Security, driver&rsquo;s license, or financial account numbers.
      </p>

      <h2>5. How we share information</h2>
      <ul>
        <li>
          <strong>With a participating loan officer Subscriber</strong> &mdash; a Borrower&rsquo;s
          inquiry is shared with a Subscriber on the platform so they can follow up, which is the
          core purpose of the platform. An inquiry that starts on a loan officer&rsquo;s own page
          goes to that loan officer. Otherwise it goes to the Subscriber who holds the ZIP code
          given with the inquiry. If no Subscriber holds that ZIP code, it goes to YPN USA&rsquo;s
          founder, a licensed loan officer.
        </li>
        <li>
          <strong>Stripe</strong> &mdash; processes Subscriber payments. We do not store full
          payment card numbers.
        </li>
        <li>
          <strong>Twilio</strong> &mdash; provides the telephony and text-message delivery
          infrastructure for the phone-intake feature and our text message program. Twilio
          processes your number only to deliver our messages.
        </li>
        <li>
          <strong>AI service providers (such as Google and Anthropic)</strong> &mdash; provide the AI
          models that generate assistant replies.
        </li>
        <li>
          <strong>Google Analytics and Microsoft Clarity</strong> &mdash; analytics on ypnus.com (see
          Section 2.3).
        </li>
        <li>
          <strong>Google Ads</strong> measures which of our ads lead to loan officer accounts and
          purchases (see Section 2.3).
        </li>
        <li>Hosting, infrastructure, email, and other service providers who process data on our behalf under contract.</li>
        <li>Regulators, law enforcement, or other parties when required by law, subpoena, or to protect rights, safety, or property.</li>
        <li>A successor entity in connection with a merger, acquisition, or sale of assets.</li>
      </ul>
      <p id="do-not-sell-or-share">
        We do not sell personal information or share it for cross-context behavioral advertising,
        as those terms are defined under the California Consumer Privacy Act, and we have not done
        so in the past 12 months. We do not knowingly sell or share the personal information of
        consumers under 16.
      </p>

      <h2>6. Financial privacy (Gramm-Leach-Bliley Act)</h2>
      <p>
        Because this platform supports licensed mortgage professionals, certain information we
        collect may be considered nonpublic personal information under the Gramm-Leach-Bliley Act.
        We limit our collection and disclosure of such information to what is described in this
        Policy, do not disclose it to unaffiliated third parties for their own marketing purposes,
        and maintain administrative, technical, and physical safeguards designed to protect it. If
        you proceed to a loan application with a Subscriber&rsquo;s sponsoring lender, that lender
        will separately provide its own required privacy notices for the loan transaction itself.
      </p>

      <h2>7. Your privacy rights</h2>
      <p>
        Depending on where you live, you may have rights to know what personal information we hold
        about you, request a copy of it, request correction or deletion, and opt out of certain
        uses (for example, under the California Consumer Privacy Act, as amended by the California
        Privacy Rights Act, and similar laws in other states). To exercise a privacy right, contact
        us using the details in Section 12. We will verify your request and respond within the
        time required by applicable law. We will not discriminate against you for exercising these
        rights.
      </p>
      <h3>7.1 California residents</h3>
      <ul>
        <li>
          <strong>Your rights:</strong> to know the categories and specific pieces of personal
          information we collect, use, and disclose; to delete it; to correct inaccurate
          information; to opt out of any sale or sharing; and to limit the use of sensitive
          personal information. We respond within 45 days, as allowed by law. An authorized agent
          may submit a request on your behalf with your written permission.
        </li>
        <li>
          <strong>Categories and sources:</strong> the identifiers, commercial and professional
          information, internet activity, and inferences described in Section 2, collected from
          you, your devices, and the Subscriber you contact, for the purposes in Section 3 and
          disclosed to the recipients in Section 5.
        </li>
        <li>
          <strong>Sensitive personal information:</strong> we do not use or disclose sensitive
          personal information for purposes that would require offering a right to limit.
        </li>
        <li id="gpc">
          <strong>Global Privacy Control:</strong> we treat a Global Privacy Control (GPC) signal
          from your browser as a valid request to opt out of the sale or sharing of personal
          information for that browser.
        </li>
        <li>
          <strong>Do Not Track:</strong> because there is no common standard for browser
          &ldquo;Do Not Track&rdquo; signals, we do not respond to them other than honoring GPC as
          described above.
        </li>
        <li>
          <strong>Shine the Light:</strong> we do not disclose personal information to third
          parties for their own direct marketing purposes.
        </li>
        <li>
          <strong>How to submit a request:</strong> email{" "}
          <a href="mailto:support@ypnus.com">support@ypnus.com</a> or call{" "}
          <a href="tel:+15595120372">(559) 512-0372</a>. We will ask for information to verify your
          identity before acting on the request.
        </li>
      </ul>

      <h2 id="text-messages">8. Communications preferences and text messages</h2>
      <p>
        If you give us your email or phone number through an intake form, chat, or call and agree
        to be contacted, YPN USA and the loan officer assigned to your request may contact you
        about that request by email or phone. Consent to be contacted is not a condition of
        obtaining any product or service.
      </p>
      <p>
        <strong>Text messages to borrowers.</strong> We text you only if you opt in, by answering yes to the
        text consent question in the ypnus.com intake chat. Texts are about your own mortgage
        request (confirmation, call scheduling, reminders, and follow-ups). Message frequency
        varies. Message and data rates may apply. Reply <strong>HELP</strong> for help or{" "}
        <strong>STOP</strong> to opt out at any time; you can also opt out of any channel using
        the contact details in Section 12. See the text message terms in our{" "}
        <Link href="/terms-of-service#text-messages">Terms of Service</Link>.
      </p>
      <p>
        <strong>Loan officer text messages.</strong> Loan officers opt in to texts only by checking
        the unchecked consent box on <Link href="/sms-opt-in">ypnus.com/sms-opt-in</Link>. Those texts
        are about their own YPN USA account (account notifications, borrower lead alerts, ZIP code
        territory lock updates, subscription alerts, and Cerebro AI assistant messages). We keep the
        mobile number, the date and time, and the exact consent wording shown, as a record of the
        opt-in. Message frequency varies. Message and data rates may apply. Reply{" "}
        <strong>HELP</strong> for help or <strong>STOP</strong> to opt out at any time.
      </p>
      <p>
        <strong>
          No mobile information will be shared with third parties or affiliates for marketing or
          promotional purposes.
        </strong>{" "}
        Your mobile phone number, text opt-in data, and consent are not sold, rented, or shared
        with any third party or lead generator. We share them only with service providers that
        help us deliver the messages you asked for (such as our text-message carrier, Twilio) and
        with the loan officer assigned to your own request so they can respond to it.
      </p>

      <h2>9. Data retention and security</h2>
      <p>
        We retain information for as long as needed to operate the platform, provide the requested
        service, and meet legal, accounting, or regulatory requirements, after which it is deleted
        or de-identified. We use reasonable administrative, technical, and physical safeguards
        designed to protect information; no method of transmission or storage is 100% secure.
      </p>

      <h2>10. Children&rsquo;s privacy</h2>
      <p>
        This platform is directed at licensed mortgage professionals and adult consumers seeking
        mortgage information. It is not directed to, and we do not knowingly collect personal
        information from, children under 13 (or under 16 where a higher age applies under
        applicable law).
      </p>

      <h2>11. Changes to this Policy</h2>
      <p>
        We may update this Policy from time to time. The &ldquo;Last updated&rdquo; date above
        reflects the most recent revision. Material changes will be posted on this page.
      </p>

      <h2>12. Contact us</h2>
      <p>
        YPN Inc. &middot; 247 N L Street, Dinuba, CA 93618
        <br />
        Email: <a href="mailto:support@ypnus.com">support@ypnus.com</a>
        <br />
        Phone: <a href="tel:+15595120372">(559) 512-0372</a>
      </p>
    </LegalPageLayout>
  );
}
