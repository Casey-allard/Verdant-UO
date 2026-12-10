Feature: Shard rules

  @ACT-01 @build
  Scenario: A targeted action requires a living actor, a nearby target and a ready target
    Given three observations supplied by the simulation
    When an actor attempts a targeted action
    Then all three observations must hold to allow it

  @SKILL-01 @build
  Scenario: Practice grants one tenth only below both the individual and aggregate caps
    Given the current skill and total skill in tenths
    When the character earns a practice gain
    Then the gain is one tenth if the skill is below 1000 and the total is below 7000
    And otherwise the gain is zero

  @SHARD-02 @build @rejects
  Scenario: An empty shard request is refused
    Given an empty request
    When the shard dispatches it
    Then the answer is "invalid request"

  @ITEM-01 @build
  Scenario: An item or coin transfer requires a positive quantity fully covered by the available stack
    Given the available balance and the requested withdrawal
    When the character tries to consume reagents, buy goods or transfer possessions
    Then a positive withdrawal up to the available amount is eligible
    And an overdraft or zero amount is ineligible

  @LAW-01 @build
  Scenario: A frontier strike is ignored unless both characters have enrolled
    Given each authenticated character's current frontier enrollment
    When either participant has opted out
    Then the frontier guest declines the strike even if the other has opted in

  @LAW-02 @build
  Scenario: An enrolled pair in guarded territory triggers intervention and a wilderness pair can strike
    Given both adjacent living characters have opted in
    When either character is inside the town guard boundary
    Then the guest orders interception
    And in the wilderness the guest permits the strike

  @ATLAS-01 @build
  Scenario: A continental tile belongs to the unique 64-tile sector whose interval contains it inside the 1024-tile axis
    Given an axis coordinate and a proposed sector
    When the map or regional presence resolves that address
    Then tiles at the shared border belong to the next sector
    And no coordinate belongs to two sectors
    And tile 1023 belongs to sector 15 and tile 1024 has no sector

  @CONTRACT-01 @build
  Scenario: A regional contract pays only at its destination with the required contribution and an active unpaid receipt
    Given an accepted regional commission asks for goods or verified kills
    When the character presents it to the destination authority
    Then an active unpaid receipt and sufficient contribution permit turn-in
    And an already paid receipt, wrong destination or insufficient contribution prevents payout
