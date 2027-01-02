import { adult } from "./families.ts";
import { trust } from "./social.ts";
import type { Person } from "./tribe.ts";
import type { Good } from "./work.ts";

export type Form = "Assembly" | "Council" | "Chief";
export type Policy = "Balanced" | "Reserves" | "Tools";
type Ballot<T extends string> = { voter: string; choice: T };
type Mandate = { form: Form; leader: string; members: string[] };
type Election = {
  kind: "Leadership";
  mandate: Mandate;
  nominations: Ballot<string>[];
  tie: string;
  votes: Ballot<Form>[];
};
type Motion = {
  kind: "Camp priorities";
  policy: Policy;
  votes: Ballot<Policy>[];
};
export type Proposal = (Election | Motion) & { deadline: number };

export const rules: Record<Form, string> = {
  Assembly: "Everyone votes. Residents choose their own jobs.",
  Council: "Three elected members vote. Residents choose their own jobs.",
  Chief: "The chief decides priorities and assigns work by need.",
};
export const effects: Record<Policy, string> = {
  Balanced: "Keep the usual supply targets.",
  Reserves: "Store two extra portions each of food and water.",
  Tools: "Store one extra tool and one extra cord.",
};
function count<T extends string>(votes: Ballot<T>[], choice: T) {
  return votes.filter((v) => v.choice === choice).length;
}
// A tied ballot favors the first tied choice in the supplied order.
function winner<T extends string>(votes: Ballot<T>[], order: T[]) {
  return order.slice().sort((a, b) => count(votes, b) - count(votes, a))[0]!;
}
export function describe(proposal: Proposal) {
  const total = proposal.votes.length;
  if (proposal.kind === "Leadership") {
    const { leader, form, members } = proposal.mandate;
    return {
      title: leader + " · " + form,
      tally:
        count(proposal.nominations, leader) +
        " of " +
        total +
        " nominated " +
        leader +
        ". " +
        count(proposal.votes, form) +
        " chose " +
        form +
        "." +
        proposal.tie,
      detail:
        (form === "Council" ? members.join(", ") + ". " : "") + rules[form],
    };
  }
  return {
    title: proposal.policy,
    tally:
      count(proposal.votes, proposal.policy) +
      " of " +
      total +
      " supported this plan.",
    detail: effects[proposal.policy],
  };
}
export function governance(
  people: Person[],
  stock: Record<Good, number>,
  record: (minute: number, text: string) => void,
) {
  let office: Mandate | undefined,
    policy: Policy = "Balanced",
    pending: Proposal | undefined;
  let electionAt = 540,
    motionAt = Infinity,
    now = 0;
  let electorate = "",
    last = "First gathering at 09:00";
  function announce(text: string) {
    last = text;
    record(now, text);
  }
  function elect(living: Person[], exclude?: string): Election {
    const merit = (p: Person) =>
      Math.min(
        20,
        Object.values(p.work.experience).reduce((a, b) => a + b, 0),
      ) +
      (p.social.trait === "Peacemaker"
        ? 6
        : p.social.trait === "Outgoing"
          ? 4
          : 0);
    const candidates = living.filter((p) => p.name !== exclude);
    const nominations = living.map((v) => {
      const score = (p: Person) => trust(v, p) + merit(p);
      const favorite = candidates
        .filter((p) => p !== v)
        .sort((a, b) => score(b) - score(a))[0]!;
      return { voter: v.name, choice: favorite.name };
    });
    candidates.sort(
      (a, b) =>
        count(nominations, b.name) - count(nominations, a.name) ||
        merit(b) - merit(a) ||
        a.name.localeCompare(b.name),
    );
    const leader = candidates[0]!;
    const votes: Ballot<Form>[] = living.map((v) => {
      const crisis = Math.min(v.food, v.water) < 30 || v.health < 70;
      const loyal = v !== leader && trust(v, leader) >= 48;
      const trait = v.social.trait;
      return {
        voter: v.name,
        choice:
          crisis || loyal || trait === "Cautious"
            ? "Chief"
            : (trait === "Reserved" &&
                  living.filter((p) => trust(v, p) >= 24).length < 2) ||
                trait === "Peacemaker"
              ? "Council"
              : "Assembly",
      };
    });
    const form = winner<Form>(votes, [
      office?.form ?? "Council",
      "Assembly",
      "Council",
      "Chief",
    ]);
    const tied = [...new Set(votes.map((v) => v.choice))].filter(
      (f) => count(votes, f) === count(votes, form),
    );
    const tie =
      tied.length < 2
        ? ""
        : office?.form === form
          ? " A tie keeps the current system."
          : !office && form === "Council"
            ? " A tie on the first vote favors a council."
            : " A tie between alternatives favors the larger voting group.";
    const members =
      form === "Council"
        ? [...candidates, ...living.filter((p) => p.name === exclude)].slice(
            0,
            3,
          )
        : form === "Chief"
          ? [leader]
          : living;
    return {
      kind: "Leadership",
      mandate: {
        form,
        leader: leader.name,
        members: members.map((p) => p.name),
      },
      votes,
      nominations,
      tie,
    };
  }
  function plan(living: Person[]): Motion {
    const voters = living.filter((p) => office!.members.includes(p.name));
    const votes: Ballot<Policy>[] = voters.map((p) => {
      const scarce = stock.food < 3 || stock.water < 3;
      const cautious =
        p.social.trait === "Cautious" || p.social.trait === "Generous";
      const choice =
        scarce || (cautious && (stock.food < 6 || stock.water < 8))
          ? "Reserves"
          : stock.tool < 2
            ? "Tools"
            : "Balanced";
      return { voter: p.name, choice };
    });
    return {
      kind: "Camp priorities",
      votes,
      policy: winner<Policy>(votes, [policy, "Reserves", "Tools", "Balanced"]),
    };
  }
  function consider(proposal: Election | Motion) {
    pending = { ...proposal, deadline: now + 360 };
    record(now, "Under discussion · " + describe(pending).title);
  }
  function resolve(proposal: Proposal, challenge = false) {
    if (proposal !== pending) return;
    pending = undefined;
    if (proposal.kind === "Leadership") {
      office = challenge
        ? elect(people.filter(adult), proposal.mandate.leader).mandate
        : proposal.mandate;
      announce(
        (challenge ? "After a new vote, " : "") +
          office.leader +
          (office.form === "Chief"
            ? " becomes chief."
            : " leads the " + office.form.toLowerCase() + "."),
      );
      electionAt = now + 3 * 1440;
      motionAt = now + 120;
    } else {
      if (!challenge) {
        policy = proposal.policy;
        // Working together on a successful motion builds mutual trust.
        const allies = people.filter((p) =>
          proposal.votes.some((v) => v.voter === p.name && v.choice === policy),
        );
        for (const a of allies)
          for (const b of allies)
            if (a !== b)
              a.social.bonds.set(b.name, Math.min(100, trust(a, b) + 7));
      }
      announce(
        (challenge ? "Plan blocked. " : "") + "Camp priorities · " + policy,
      );
      motionAt = now + 1440;
    }
  }
  let authority: { readonly policy: Policy } | undefined;
  function setAuthority(next?: { readonly policy: Policy }) {
    authority = next;
    office = undefined;
    pending = undefined;
    policy = "Balanced";
    electorate = "";
    electionAt = now + 30;
    motionAt = Infinity;
    announce(
      next ? "Local government suspended." : "Local elections restored.",
    );
  }
  function tick(minute: number) {
    now = minute;
    if (authority) return;
    const living = people.filter(adult);
    const names = living.map((p) => p.name).join(",");
    if (electorate && electorate !== names) {
      pending = undefined;
      if (
        (office && !living.some((p) => p.name === office!.leader)) ||
        living.length < 3
      ) {
        office = undefined;
        policy = "Balanced";
      } else if (office)
        office.members = office.members.filter((name) =>
          living.some((p) => p.name === name),
        );
      electionAt = now + 30;
      motionAt = Infinity;
      announce(
        living.length < 3
          ? "Too few adults for a government."
          : "The camp will vote again.",
      );
    }
    electorate = names;
    if (living.length < 3) return;
    if (pending) {
      if (now >= pending.deadline) resolve(pending);
      return;
    }
    if (now >= electionAt) consider(elect(living));
    else if (office && now >= motionAt) {
      const motion = plan(living);
      if (motion.policy !== policy) consider(motion);
      else motionAt = now + 720;
    }
  }
  return {
    tick,
    resolve,
    setAuthority,
    get office() {
      return office;
    },
    get policy() {
      return authority?.policy ?? policy;
    },
    get pending() {
      return pending;
    },
    get last() {
      return last;
    },
  };
}
