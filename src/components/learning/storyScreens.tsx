/**
 * Obálky příběhových obrazovek 1.18.5 pro code-splitting.
 *
 * Datové soubory (decisionStories185 ~259 kB, spotDanger185,
 * socialStories185) dřív importoval přímo App.tsx, takže byly
 * v hlavním bundlu, i když dítě příběhy vůbec neotevřelo.
 * Tyhle obálky data načtou až s příslušnou obrazovkou
 * (React.lazy v App.tsx); props z App jsou jen id a preference
 * témat, výběr viditelných položek dělá obálka stejně jako dřív App.
 * V PWA jsou chunky v precache a v APK vložené, takže offline
 * chování se nemění.
 */
import { visibleItems, type TopicPreferences } from "../../data/learning185";
import type { AppLanguage } from "../../types";
import { DECISION_STORIES } from "../../data/decisionStories185";
import { SPOT_DANGER_SCENES } from "../../data/spotDanger185";
import { SOCIAL_STORIES } from "../../data/socialStories185";
import SpotDangerList from "./SpotDangerList";
import SpotDangerDetail from "./SpotDangerDetail";
import DecisionStoriesList from "./DecisionStoriesList";
import DecisionStoryDetail from "./DecisionStoryDetail";
import SocialStoriesList from "./SocialStoriesList";
import SocialStoryDetail from "./SocialStoryDetail";

interface ListProps {
  topics?: TopicPreferences;
  onSelect: (id: string) => void;
  onBack: () => void;
}

interface DetailProps {
  id: string;
  onBack: () => void;
}

export function SpotDangerListScreen({ topics, onSelect, onBack }: ListProps) {
  return (
    <SpotDangerList
      scenes={visibleItems(SPOT_DANGER_SCENES, topics)}
      total={SPOT_DANGER_SCENES.length}
      onSelect={(scene) => onSelect(scene.id)}
      onBack={onBack}
    />
  );
}

export function SpotDangerDetailScreen({ id, onBack }: DetailProps) {
  const scene = SPOT_DANGER_SCENES.find((x) => x.id === id);
  return scene ? <SpotDangerDetail scene={scene} onBack={onBack} /> : null;
}

export function DecisionStoriesListScreen({ topics, onSelect, onBack }: ListProps) {
  return (
    <DecisionStoriesList
      stories={visibleItems(DECISION_STORIES, topics)}
      total={DECISION_STORIES.length}
      onSelect={(story) => onSelect(story.id)}
      onBack={onBack}
    />
  );
}

export function DecisionStoryDetailScreen({ id, onBack }: DetailProps) {
  const story = DECISION_STORIES.find((x) => x.id === id);
  return story ? <DecisionStoryDetail story={story} onBack={onBack} /> : null;
}

export function SocialStoriesListScreen({ topics, onSelect, onBack }: ListProps) {
  return (
    <SocialStoriesList
      stories={visibleItems(SOCIAL_STORIES, topics)}
      total={SOCIAL_STORIES.length}
      onSelect={(story) => onSelect(story.id)}
      onBack={onBack}
    />
  );
}

export function SocialStoryDetailScreen({ id, language, onBack }: DetailProps & { language?: AppLanguage }) {
  const story = SOCIAL_STORIES.find((x) => x.id === id);
  return story ? <SocialStoryDetail story={story} language={language} onBack={onBack} /> : null;
}
