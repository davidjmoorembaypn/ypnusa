// Made-up people for the test copy. Every email is on example.com and every phone number is a
// 555-01xx number, both reserved for examples, so nothing here can reach a real person.
const OFFICER = { id: "acct_testofficer01", email: "sample.officer@example.com", name: "Sam Sample", zip: "10001" };

const BORROWERS = [
  { name: "Avery Example", program: "CONVENTIONAL", quality: "prime", urgency: "high", stage: "new_lead", daysAgo: 0 },
  { name: "Blake Sample", program: "REFI", quality: "strong", urgency: "standard", stage: "contacted", daysAgo: 3 },
  { name: "Casey Testcase", program: "FHA", quality: "strong", urgency: "standard", stage: "application", daysAgo: 12 },
  { name: "Drew Placeholder", program: "HELOC", quality: "developing", urgency: "low", stage: "processing", daysAgo: 24 },
  { name: "Emery Demo", program: "VA", quality: "prime", urgency: "high", stage: "closed", daysAgo: 60 },
];

/** The data file a new test copy starts with. */
function sampleStore(now = Date.now()) {
  const at = (days) => new Date(now - days * 86_400_000).toISOString();
  const borrowerLeads = [];
  const crmLeads = [];
  BORROWERS.forEach((person, i) => {
    const id = `lead_test_${i + 1}`;
    const qualification = {
      programScores: { overallScore: 60 + i * 5 },
      leadQuality: person.quality,
      urgency: person.urgency,
      recommendedNextStep: "Made-up borrower for the test copy.",
      rationale: ["Sample data"],
    };
    borrowerLeads.push({
      id,
      createdAt: at(person.daysAgo),
      funnelSource: "test-copy",
      answers: {
        loanProgram: person.program,
        name: person.name,
        email: `${person.name.split(" ")[0].toLowerCase()}@example.com`,
        phone: `555555010${i + 1}`,
        contactConsent: false,
        zip: OFFICER.zip,
      },
      qualification,
      assignedLoId: OFFICER.id,
      crmLeadId: `crm_test_${i + 1}`,
    });
    crmLeads.push({
      id: `crm_test_${i + 1}`,
      createdAt: at(person.daysAgo),
      borrowerLeadId: id,
      funnelSource: "test-copy",
      assignedLoId: OFFICER.id,
      status: person.stage,
      notes: ["Sample data"],
      qualificationSnapshot: qualification,
    });
  });
  return {
    loanOfficers: [
      {
        id: OFFICER.id,
        name: OFFICER.name,
        email: OFFICER.email,
        specialties: ["FHA", "VA", "CONVENTIONAL", "DSCR", "HELOC", "REFI", "JUMBO"],
        weeklyWindows: [1, 2, 3, 4, 5].map((dow) => ({ dow, startMin: 17 * 60, endMin: 24 * 60 })),
        entitlementTier: "elite",
        entitlementStatus: "active",
        cerebroReplyMode: "approve",
      },
    ],
    accounts: [{ id: OFFICER.id, email: OFFICER.email, role: "mlo", createdAt: at(90), source: "email_signup", name: OFFICER.name }],
    revenueSubscriptions: [
      {
        id: "sub_test_1",
        createdAt: at(90),
        startedAt: at(90),
        tier: "elite",
        status: "active",
        source: "admin_adjustment",
        ownerLoId: OFFICER.id,
        ownerEmail: OFFICER.email,
        company: "Sample Lending (made up)",
        claimedZips: [OFFICER.zip],
      },
    ],
    borrowerLeads,
    crmLeads,
  };
}

module.exports = { OFFICER, sampleStore };
