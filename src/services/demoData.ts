import {
  type AutomationChecklist,
  type FetchPipelineResponse,
  type FormSubmission,
  type InnovationArticle,
  type NewsletterSendRecord,
  type Subscriber,
} from '../types.ts';

const nowIso = () => new Date().toISOString();
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();

export const DEMO_USER_EMAIL = 'demo@innovationradar.local';
export const DEMO_USER_NAME = 'Demo Workspace';

export function buildDemoSubscribers(): Subscriber[] {
  return [
    {
      id: 'demo-sub-1',
      email: 'alex.demo@example.com',
      name: 'Alex Rivera (Demo)',
      selected: true,
      unsubscribed: false,
      addedAt: hoursAgo(48),
    },
    {
      id: 'demo-sub-2',
      email: 'priya.demo@example.com',
      name: 'Priya Nair (Demo)',
      selected: true,
      unsubscribed: false,
      addedAt: hoursAgo(30),
    },
    {
      id: 'demo-sub-3',
      email: 'marco.demo@example.com',
      name: 'Marco Chen (Demo)',
      selected: true,
      unsubscribed: false,
      addedAt: hoursAgo(12),
    },
    {
      id: 'demo-sub-4',
      email: 'hana.demo@example.com',
      name: 'Hana Sato (Demo)',
      selected: false,
      unsubscribed: true,
      addedAt: hoursAgo(96),
    },
  ];
}

export function buildDemoFetchData(): FetchPipelineResponse {
  const articles: InnovationArticle[] = [
    {
      id: 'demo-art-1',
      title: '[Sample] Solid-State Sodium Battery Prototype Demonstrates Faster Cold-Weather Charging',
      url: 'https://www.sciencedaily.com/news/matter_energy/batteries/',
      publishedAt: hoursAgo(4),
      sourceName: 'Sample Demo Item',
      sourceId: 'demo-source',
      description:
        'Illustrative demo preview entry showing how Innovation Radar AI ranks and summarizes energy storage discoveries. Click Fetch Latest Innovations to load real live RSS articles.',
      summary:
        'Illustrative demo preview entry showing how ranked renewable energy summaries appear in your newsletter digest. Click Fetch Latest Innovations for live RSS research.',
      whyItMatters:
        'Demonstrates the newsletter layout for high-priority breakthroughs with clear source attribution and impact callouts.',
      realWorldApplications: [
        'Grid-scale renewable energy storage in cold climates',
        'Lower-cost urban electric transit and microgrid backup packs',
      ],
      industry: 'Renewable Energy',
      rankScore: 90,
      rankReasons: ['Sample demo entry', 'High-impact formatting preview'],
      isTopPick: true,
    },
    {
      id: 'demo-art-2',
      title: '[Sample] Autonomous Field Robot Maps Crop Stress Using Multispectral Imaging',
      url: 'https://agfundernews.com/',
      publishedAt: hoursAgo(8),
      sourceName: 'Sample Demo Item',
      sourceId: 'demo-source',
      description:
        'Sample preview entry demonstrating how robotics and agricultural research discoveries are classified and presented across the 18 industries.',
      summary:
        'Sample preview entry demonstrating how agricultural robotics discoveries appear in your dashboard feed and industry-grouped digest.',
      whyItMatters:
        'Illustrates cross-industry categorization between robotics hardware and precision farming applications.',
      realWorldApplications: [
        'Early pest and irrigation stress detection across large farms',
        'Reduced fertilizer and water input usage',
      ],
      industry: 'Agriculture',
      rankScore: 84,
      rankReasons: ['Sample demo entry'],
      isTopPick: true,
    },
    {
      id: 'demo-art-3',
      title: '[Sample] Open-Source Compiler Pass Cuts Edge AI Inference Latency',
      url: 'https://spectrum.ieee.org/',
      publishedAt: hoursAgo(11),
      sourceName: 'Sample Demo Item',
      sourceId: 'demo-source',
      description:
        'Sample preview entry showing how software engineering and artificial intelligence announcements are formatted with actionable takeaways.',
      summary:
        'Sample preview entry showing how AI and software engineering discoveries are summarized for technical newsletter subscribers.',
      whyItMatters:
        'Helps readers quickly spot practical software tooling improvements and open-source engineering releases.',
      realWorldApplications: [
        'Faster on-device inference for embedded sensors and wearables',
        'Lower compute cost for small engineering teams',
      ],
      industry: 'Artificial Intelligence',
      rankScore: 82,
      rankReasons: ['Sample demo entry'],
      isTopPick: true,
    },
    {
      id: 'demo-art-4',
      title: '[Sample] Low-Carbon Mineralized Concrete Cures Faster in Modular Building Trials',
      url: 'https://newatlas.com/',
      publishedAt: hoursAgo(15),
      sourceName: 'Sample Demo Item',
      sourceId: 'demo-source',
      description:
        'Sample entry demonstrating construction and civil engineering categorization inside the Innovation Radar AI newsletter.',
      summary:
        'Sample entry illustrating how sustainable materials research appears inside industry-wise newsletter sections.',
      whyItMatters:
        'Shows how civil engineering and construction teams can scan emerging materials updates in seconds.',
      realWorldApplications: [
        'Prefabricated commercial and residential structural elements',
        'Lower embodied carbon across municipal infrastructure projects',
      ],
      industry: 'Construction',
      rankScore: 78,
      rankReasons: ['Sample demo entry'],
      isTopPick: true,
    },
    {
      id: 'demo-art-5',
      title: '[Sample] Compact Optical Biosensor Accelerates Point-of-Care Diagnostics',
      url: 'https://phys.org/technology-news/',
      publishedAt: hoursAgo(19),
      sourceName: 'Sample Demo Item',
      sourceId: 'demo-source',
      description:
        'Sample entry demonstrating healthcare and biotechnology article cards and expandable summary drawers.',
      summary:
        'Sample entry demonstrating how medical diagnostics and biosensor developments are structured for email readers.',
      whyItMatters:
        'Illustrates concise, readable summaries linking straight back to the original research publication.',
      realWorldApplications: [
        'Rapid clinic-side screening in low-resource environments',
        'Continuous lab-grade assay monitoring',
      ],
      industry: 'Healthcare',
      rankScore: 75,
      rankReasons: ['Sample demo entry'],
      isTopPick: true,
    },
    {
      id: 'demo-art-6',
      title: '[Sample] Lightweight Composite Wing Fairing Undergoes Wind-Tunnel Verification',
      url: 'https://www.nasa.gov/news-release/',
      publishedAt: hoursAgo(23),
      sourceName: 'Sample Demo Item',
      sourceId: 'demo-source',
      description:
        'Sample entry demonstrating how additional discoveries appear under Industry-Wise Discoveries below the Top 5 section.',
      summary:
        'Sample entry demonstrating secondary industry-grouped discoveries in the responsive HTML email template.',
      whyItMatters:
        'Shows how subscribers get both a curated Top 5 executive briefing and deeper sector-specific coverage.',
      realWorldApplications: [
        'Reduced drag and fuel burn in regional aviation',
        'Composite structures for autonomous aerial systems',
      ],
      industry: 'Aerospace',
      rankScore: 70,
      rankReasons: ['Sample demo entry'],
      isTopPick: false,
    },
  ];

  return {
    fetchedAt: nowIso(),
    totalRawItems: 6,
    duplicatesRemoved: 0,
    irrelevantFiltered: 0,
    articles,
    topFive: articles.slice(0, 5),
    sourceResults: [
      {
        sourceId: 'demo-source',
        sourceName: 'Sample Demo Preview',
        url: 'https://example.com/demo',
        ok: true,
        itemsFound: 6,
        itemsKept: 6,
        fetchedAt: nowIso(),
      },
    ],
    issueKey: `${nowIso().slice(0, 10)}-demo`,
  };
}

export function buildDemoFormSubmissions(): FormSubmission[] {
  return [
    {
      id: 'demo-fsub-1',
      formId: 'demo-form',
      formName: 'Main Website Signup',
      email: 'marco.demo@example.com',
      name: 'Marco Chen (Demo)',
      organization: 'Grid Labs (Demo)',
      interests: ['Renewable Energy', 'Electrical Engineering'],
      submittedAt: hoursAgo(12),
      status: 'imported',
    },
  ];
}

export function buildDemoSendHistory(): NewsletterSendRecord[] {
  return [];
}

export function buildDemoChecklist(): AutomationChecklist {
  return {
    gmailConnected: false,
    sourcesReviewed: true,
    subscribersAdded: true,
    testEmailSent: false,
    appsScriptCopied: false,
    dailyTriggerInstalled: false,
    websiteFormConnected: true,
    googleSheetConnected: false,
  };
}
