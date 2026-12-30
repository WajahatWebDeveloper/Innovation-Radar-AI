import { useState } from 'react';
import {
  Cpu,
  Cog,
  Landmark,
  Code2,
  Brain,
  Sprout,
  HeartPulse,
  Bot,
  Sun,
  Car,
  Rocket,
  Building2,
  Dna,
  Factory,
  Leaf,
  GraduationCap,
  Radio,
  Sparkles,
} from 'lucide-react';
import { type Industry } from '../types.ts';

function IndustryIcon({ industry, className }: { industry: Industry; className: string }) {
  switch (industry) {
    case 'Electrical Engineering':
      return <Cpu className={className} />;
    case 'Mechanical Engineering':
      return <Cog className={className} />;
    case 'Civil Engineering':
      return <Landmark className={className} />;
    case 'Software Engineering':
      return <Code2 className={className} />;
    case 'Artificial Intelligence':
      return <Brain className={className} />;
    case 'Agriculture':
      return <Sprout className={className} />;
    case 'Healthcare':
      return <HeartPulse className={className} />;
    case 'Robotics':
      return <Bot className={className} />;
    case 'Renewable Energy':
      return <Sun className={className} />;
    case 'Automotive':
      return <Car className={className} />;
    case 'Aerospace':
      return <Rocket className={className} />;
    case 'Construction':
      return <Building2 className={className} />;
    case 'Biotechnology':
      return <Dna className={className} />;
    case 'Manufacturing':
      return <Factory className={className} />;
    case 'Environmental Technology':
      return <Leaf className={className} />;
    case 'Education Technology':
      return <GraduationCap className={className} />;
    case 'Telecommunications':
      return <Radio className={className} />;
    default:
      return <Sparkles className={className} />;
  }
}

interface ArticleThumbnailProps {
  imageUrl?: string;
  title: string;
  industry: Industry;
  className?: string;
}

export function ArticleThumbnail({
  imageUrl,
  title,
  industry,
  className = 'w-full h-40',
}: ArticleThumbnailProps) {
  const [failed, setFailed] = useState(false);

  if (imageUrl && !failed) {
    return (
      <div className={`relative overflow-hidden bg-slate-100 ${className}`}>
        <img
          src={imageUrl}
          alt={title}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden bg-slate-100 flex flex-col items-center justify-center p-4 text-center border-b border-slate-200/70 ${className}`}
      aria-hidden="true"
    >
      <IndustryIcon industry={industry} className="w-7 h-7 text-slate-400 mb-2" />
      <span className="text-xs font-medium text-slate-500 max-w-[18ch] truncate">
        {industry}
      </span>
    </div>
  );
}
