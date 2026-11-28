import { Link } from "react-router-dom";

export type LegalReviewPage = "privacy" | "terms" | "payments";

type Section = { heading: string; paragraphs: string[] };
type Review = { title: string; sections: Section[] };

const reviews: Record<LegalReviewPage, Review> = {
  privacy: {
    title: "Privacy notice",
    sections: [
      { heading: "Who is responsible for your information?", paragraphs: ["CareerSourcer is a learning platform for exploring skills, working on projects and tracking progress. The legal identity, business address and monitored privacy contact of the operator must be confirmed before this notice is published."] },
      { heading: "Information you provide", paragraphs: ["When you create an account, we process your email address, display name and authentication information. If you use Google sign-in, the account information returned by Google is also used to sign you in.", "Learning tools can store your chosen subjects, completed lessons, progress, project evidence, goals and learning preferences. Atlas can process the messages you send, selected learning context, recent conversations and project information. Some information is stored in your browser and some is saved to your account.", "Team workspaces can contain messages, tasks, project files and contributions. If you publish a Collaboration Pool profile, signed-in learners can see the profile and any contact details you choose to include. Do not share your home address, school address, identification numbers or other sensitive information.", "If paid checkout becomes available, payment processing can involve your phone number, transaction references, payment amounts, plan and payment status. Never enter your M-Pesa PIN in CareerSourcer."] },
      { heading: "Why this information is used", paragraphs: ["Information supports account access, learning progress, project collaboration, optional mentoring, payment verification, security and troubleshooting. The operator must document a lawful basis for each purpose and identify which information is required and which is optional before publication.", "Atlas provides AI-assisted guidance, not a professional assessment of your abilities. Avoid sharing confidential or sensitive information in prompts or uploaded work."] },
      { heading: "Who may receive information", paragraphs: ["CareerSourcer uses external services for hosting and account storage, including Vercel and Supabase. Google may process sign-in information when you choose that method. If AI generation is enabled, requests containing messages and relevant learning context can be sent to the configured AI provider, OpenAI. If payment services are enabled, Safaricom M-Pesa and potentially Stripe may receive payment information as appropriate.", "Team members can see information shared in their workspaces. Published Pool profiles are visible to signed-in learners. Authorized administrators may access certain account or learning records for platform operation; access controls and staff access practices need to be documented.", "Provider agreements, actual hosting regions, any cross-border transfers and applicable safeguards must be verified before this notice becomes effective."] },
      { heading: "Storage, retention and security", paragraphs: ["Account information and learning records may be saved in the database and in local browser storage. On a shared computer, sign out and clear site data when finished. Clearing your browser does not delete information saved to your account.", "The platform uses account authentication, database access controls and restricted payment operations. No system can guarantee complete security. The operator must confirm retention periods, backup deletion procedures, incident response and the process for handling access and deletion requests before publication."] },
      { heading: "Children and young learners", paragraphs: ["There is no proposed upper age limit. Before processing children's information, CareerSourcer must establish appropriate age checks, verifiable parent or guardian consent where required, and safeguards that protect the child's interests. The current account and collaboration flows must be assessed and updated before a public launch involving children."] },
      { heading: "Your choices and rights", paragraphs: ["Depending on applicable law, you can ask to see or correct your information, object to processing, request deletion or restriction, receive a portable copy where applicable, or withdraw consent where processing relies on consent. Some information may need to be retained for lawful reasons.", "A verified privacy contact and a tested request-handling procedure must be provided before publication. You may also contact Kenya's Office of the Data Protection Commissioner (ODPC) about data protection concerns."] },
    ],
  },
  terms: {
    title: "Terms of use",
    sections: [
      { heading: "About CareerSourcer", paragraphs: ["CareerSourcer helps you explore practical skills in technology, business and creative work. Lessons, project exercises and Atlas guidance are learning resources. They do not guarantee employment, income, qualifications or admission to a school.", "The legal operator, business contact, effective date and acceptance process must be confirmed before these terms are used as an agreement."] },
      { heading: "Accounts and eligibility", paragraphs: ["Use accurate account information and keep your sign-in credentials private. Do not use another person's account or attempt to bypass access controls. Report suspected unauthorized access through the verified support channel once it is established.", "The service is intended to support learning at different stages of life. Where a learner is a child, legally appropriate parent or guardian involvement and safety checks must be in place before account processing is permitted."] },
      { heading: "Learning and Atlas", paragraphs: ["You are responsible for checking advice, code and external resources before relying on them. Atlas may make mistakes. It is not a substitute for qualified medical, legal, financial or other professional advice.", "Features can be limited during beta testing, including AI generation and paid services. Do not assume an unavailable feature is part of a paid plan."] },
      { heading: "Projects and collaboration", paragraphs: ["Only submit work you have the right to share. Respect the rights of other creators and team members. Do not upload confidential information, impersonate others, harass people, send spam or share illegal content.", "A limited permission to store, process and display submitted work for the learning or collaboration feature is proposed. The final scope and duration of that permission must be reviewed; it should not transfer ownership of a learner's original work.", "Be cautious about requests for money, private contact details or personal meetings from other learners. CareerSourcer cannot verify every external contact or opportunity. A reporting and moderation process must be in place before broad collaboration access is launched."] },
      { heading: "Plans and service changes", paragraphs: ["Paid plans are subject to the actual offer at checkout, including price, period, available features and payment conditions. Read the payment information before buying. Changes to a service must respect existing agreements and applicable consumer rights.", "Account suspension and termination procedures, notice, review and data handling must be finalized. Nothing in these draft terms removes rights that cannot lawfully be waived."] },
      { heading: "Questions and disputes", paragraphs: ["The final terms must identify the legal operator, its contact details, the applicable dispute procedure and any legally required disclosures. Users must retain their statutory consumer and data protection rights."] },
    ],
  },
  payments: {
    title: "Payments, cancellation and refunds",
    sections: [
      { heading: "Beta status", paragraphs: ["Paid checkout is intended to remain unavailable until the payment safeguards and launch requirements have been verified. The free learning option does not require payment."] },
      { heading: "Planned prices", paragraphs: ["The current displayed monthly plan prices are Explorer (free), Basic (KSh 99), Plus (KSh 299) and Pro (KSh 499). These are planned offers, not a request to pay. The final checkout must disclose the total price, payment period, taxes or charges where applicable, and features that are actually available."] },
      { heading: "How payment confirmation works", paragraphs: ["An M-Pesa STK prompt or an existing subscription does not confirm a new payment. A specific transaction must be verified before confirming payment or granting the corresponding subscription. A failed or uncertain payment needs investigation before another payment is attempted.", "The current checkout still needs the separate security repair and verified transaction status handling before this wording can be relied upon as an operational promise."] },
      { heading: "Renewals, cancellation and refunds", paragraphs: ["Before paid checkout is enabled, the operator must decide and disclose the renewal method, cancellation steps, handling of plan changes, refund eligibility, timelines and the support contact. Do not describe M-Pesa as automatic recurring billing unless that is implemented and verified.", "Duplicate charges, paid but unactivated subscriptions and legally required cancellation or refund rights need a tested resolution process. No blanket no-refund rule is proposed. Statutory consumer rights remain applicable."] },
    ],
  },
};

export default function LegalReview({ page }: { page: LegalReviewPage }) {
  const review = reviews[page];
  return (
    <main className="mx-auto max-w-3xl px-6 py-12 text-foreground">
      <Link to="/" className="text-sm text-primary underline">Back to CareerSourcer</Link>
      <div role="note" className="my-6 rounded-xl border border-border bg-card p-4 text-sm">
        <strong>Internal draft for review only.</strong> This is not an active policy or agreement. Do not publish or rely on it until the operator details, privacy practices and launch safeguards are confirmed.
      </div>
      <h1 className="mb-6 text-3xl font-bold">{review.title}</h1>
      <nav aria-label="Legal drafts" className="mb-8 flex flex-wrap gap-4 text-sm">
        <Link to="/legal-review/privacy" className="text-primary underline">Privacy notice</Link>
        <Link to="/legal-review/terms" className="text-primary underline">Terms of use</Link>
        <Link to="/legal-review/payments" className="text-primary underline">Payments and refunds</Link>
      </nav>
      <div className="space-y-8">
        {review.sections.map(section => (
          <section key={section.heading} className="space-y-3">
            <h2 className="text-xl font-semibold">{section.heading}</h2>
            {section.paragraphs.map(paragraph => <p key={paragraph} className="leading-relaxed text-muted-foreground">{paragraph}</p>)}
          </section>
        ))}
      </div>
      {page === "privacy" && <p className="mt-8 text-sm"><a href="https://www.odpc.go.ke/file-a-complaint/" target="_blank" rel="noopener noreferrer" className="text-primary underline">ODPC complaint information</a></p>}
    </main>
  );
}
