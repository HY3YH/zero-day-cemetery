import { useQuery } from '@tanstack/react-query';
import { demoAssets, demoIntelSources } from '../data/demo-data';
import { apiClient, isStaticDemo, STATIC_DEMO_NOTICE } from '../lib/api-client';
import { sandboxAuditTrail, sandboxTasks, sandboxVulnerabilities } from '../lib/sandbox';

const browserFallback = <T,>(data: T) => ({
  data,
  mode: 'synthetic' as const,
  connected: false,
  notice: isStaticDemo()
    ? STATIC_DEMO_NOTICE
    : 'Checking the local API while clearly labeled browser demonstration data remains available.',
});

export function useConnection() {
  return useQuery({ queryKey: ['connection'], queryFn: () => apiClient.connection(), staleTime: 30_000, retry: false });
}

// Initial data reads the browser sandbox, so changes made in this tab show before the first refetch.
export function useVulnerabilities() {
  return useQuery({
    queryKey: ['vulnerabilities'],
    queryFn: () => apiClient.vulnerabilities(),
    initialData: () => browserFallback(sandboxVulnerabilities()),
    initialDataUpdatedAt: 0,
    refetchOnMount: 'always',
    staleTime: 60_000,
    retry: false,
  });
}

export function useAssets() {
  return useQuery({
    queryKey: ['assets'],
    queryFn: () => apiClient.assets(),
    initialData: browserFallback(demoAssets),
    initialDataUpdatedAt: 0,
    refetchOnMount: 'always',
    staleTime: 60_000,
    retry: false,
  });
}

export function useRemediations() {
  return useQuery({
    queryKey: ['remediations'],
    queryFn: () => apiClient.remediations(),
    initialData: () => browserFallback(sandboxTasks()),
    initialDataUpdatedAt: 0,
    refetchOnMount: 'always',
    staleTime: 30_000,
    retry: false,
  });
}

export function useIntelligence() {
  return useQuery({
    queryKey: ['intelligence'],
    queryFn: () => apiClient.intelligence(),
    initialData: browserFallback(demoIntelSources),
    initialDataUpdatedAt: 0,
    refetchOnMount: 'always',
    staleTime: 60_000,
    retry: false,
  });
}

export function useAudit() {
  return useQuery({
    queryKey: ['audit'],
    queryFn: () => apiClient.audit(),
    initialData: () => browserFallback(sandboxAuditTrail()),
    initialDataUpdatedAt: 0,
    refetchOnMount: 'always',
    staleTime: 30_000,
    retry: false,
  });
}
