/-!
# Two facts the method rests on

1. A load generator that is too slow can only shrink the ratio of two servers. So a difference that
   was measured is at least partly real, and a small one proves nothing until the generator is
   ruled out as the limit.
2. The range of `n` machines misses the true median only when all of them fall on the same side of
   it: in exactly 2 of the 2^n equally likely cases.

Checked by `lean proofs/Method.lean`, with no library beyond Lean itself.
-/

namespace Method

/-- What a generator that can send `g` requests per second sees of a server that can answer `s`. -/
def seen (s g : Nat) : Nat := min s g

/-- The measured ratio never exceeds the true one: `seen a / seen b ≤ a / b`, without division. -/
theorem generator_never_inflates (a b g : Nat) (h : b ≤ a) :
    seen a g * b ≤ a * seen b g := by
  unfold seen
  rcases Nat.le_total b g with hb | hb
  · rw [Nat.min_eq_left hb]
    exact Nat.mul_le_mul_right b (Nat.min_le_left a g)
  · rw [Nat.min_eq_right hb, Nat.min_eq_right (Nat.le_trans hb h), Nat.mul_comm a g]
    exact Nat.mul_le_mul_left g h

/-- It never turns the order of two servers around either. -/
theorem generator_keeps_order (a b g : Nat) (h : b ≤ a) : seen b g ≤ seen a g := by
  unfold seen
  omega

/-- A generator slower than both servers sees no difference at all. -/
theorem slow_generator_sees_nothing (a b g : Nat) (ha : g ≤ a) (hb : g ≤ b) :
    seen a g = seen b g := by
  unfold seen
  omega

/-- Every way `n` machines can fall above (`true`) or below (`false`) the true median. -/
def sides : Nat → List (List Bool)
  | 0 => [[]]
  | n + 1 => (sides n).map (true :: ·) ++ (sides n).map (false :: ·)

/-- There are `2^n` of them. -/
theorem sides_length (n : Nat) : (sides n).length = 2 ^ n := by
  induction n with
  | zero => rfl
  | succ n ih => simp [sides, ih, Nat.pow_succ]; omega

/-- All machines on the side `b`: the range of the measurements lies next to the median. -/
def all (b : Bool) (l : List Bool) : Bool := l.all (· == b)

theorem all_on_one_side (b : Bool) (n : Nat) : (sides n).countP (all b) = 1 := by
  induction n with
  | zero => rfl
  | succ n ih =>
    have same : (all b ∘ (b :: ·)) = all b := by
      funext l; simp [all]
    have other : (all b ∘ ((!b) :: ·)) = fun _ => false := by
      funext l; cases b <;> simp [all]
    cases b <;> simp_all [sides, List.countP_append, List.countP_map]

/-- The range misses the median when all machines are above it or all are below it. -/
def misses (l : List Bool) : Bool := all true l || all false l

/-- With at least one machine the two ways of missing exclude each other, so exactly 2 of the
`2^n` cases miss: the range covers the median with probability `1 - 2 / 2^n`. -/
theorem range_misses_twice (n : Nat) : (sides (n + 1)).countP misses = 2 := by
  have up := all_on_one_side true n
  have down := all_on_one_side false n
  have t : (misses ∘ (true :: ·)) = all true := by
    funext l; simp [misses, all]
  have f : (misses ∘ (false :: ·)) = all false := by
    funext l; simp [misses, all]
  simp [sides, List.countP_append, List.countP_map, t, f, up, down]

end Method
