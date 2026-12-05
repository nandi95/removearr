<script setup lang="ts">
import type { Candidate } from '~/composables/useLibrary';

const props = defineProps<{ candidate: Candidate; size?: 'xs' | 'sm' | 'md' }>();
const { keep, unkeep } = useLibrary();
const toast = useToast();
const loading = ref(false);

async function run(action: () => Promise<void>, title: string) {
    loading.value = true;
    try {
        await action();
        toast.add({ title, description: props.candidate.title, icon: 'i-lucide-bookmark', color: 'neutral' });
    } catch (error: any) {
        toast.add({ title: 'Failed', description: error?.data?.message ?? String(error), color: 'error' });
    } finally {
        loading.value = false;
    }
}

const items = computed(() => props.candidate.status === 'snoozed'
    ? [{ label: 'Stop keeping', icon: 'i-lucide-bookmark-x', onSelect: async () => run(async () => unkeep(props.candidate), 'Back in review') }]
    : keepOptions().map(o => ({ label: o.label, icon: o.icon, onSelect: async () => run(async () => keep(props.candidate, o.until), o.done) })));
</script>

<template>
    <UDropdownMenu :items="items">
        <UButton :icon="candidate.status === 'snoozed' ? 'i-lucide-bookmark-check' : 'i-lucide-bookmark'"
                 label="Keep"
                 color="neutral"
                 variant="subtle"
                 :size="size ?? 'sm'"
                 :loading="loading"
                 trailing-icon="i-lucide-chevron-down" />
    </UDropdownMenu>
</template>
