import {
  FlockLoading,
  FlockPageHeading,
} from '@/components/admin/flock-workspace';

export default function Loading() {
  return (
    <div className="@container mx-auto w-full min-w-0 max-w-[1230px] [&_[data-slot=native-select-wrapper]]:w-full">
      <FlockPageHeading register />
      <FlockLoading label="Loading registration" />
    </div>
  );
}
